// Obraz toru szybkiego ruchu (src/3d/tor21) bez karty: budżet kadru na całym przejeździe, poziomy bez dziur, położenia, rampa na obu
// planetach, światło cewek, WGSL z budowy three i rysunek na atrapie urządzenia. Umowa: docs/nowa-gra/KONTRAKT-tor-w-grze.md.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { uniform } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { planOrbity21 } from '../src/game/ringStocznia/orbita21.js';
import { STATKI_WIELKIE, utworzTrase21, Z_TORU } from '../src/game/tor21/trasa21.js';
import { objazdWyrzutni21 } from '../src/game/tor21/objazd21.js';
import { wczytajZestaw21 } from '../src/3d/tor21/zestaw21.js';
import { wczytajTor21 } from '../src/3d/tor21/tor21.js';
import { jasnoscFali } from '../src/3d/tor21/falaToru.js';
import { CIEN, ZAWIAS, linieTunelu, mapaCienia, mapyCzola, mocKodu, slonceZMapy, spakujNormalna, wstega, zbudujPule } from '../src/3d/tor21/geometria21.js';
import { wybierzPlatforme } from '../src/gra/tor/platforma.js';
import { POLA, PROGI_TORU } from '../src/3d/tor21/rozklad21.js';
import { WARIANT_INSTANCJI } from '../src/3d/rozgrzewka.js';

globalThis.self ??= globalThis;
globalThis.fetch = async (u) => { try { return new Response(readFileSync(u)); } catch { return new Response('', { status: 404 }); } };
const HALA = { dlugosc: 1, gruboscBramy: 1, odRingu: 0, polowaObrysu: 1 }, SLONCE = { x: 5.9e7, y: 2.4e7 };
const PLANETY = { 'Planeta 21': 5675000, Ziemia: 6371000 };
async function tor(R = PLANETY['Planeta 21'], kadlub = null) {
  const plan = planOrbity21({ x: 3e6, y: -2e6, R }, { x: SLONCE.x + 3e6, y: SLONCE.y + 2e6 }, HALA), trasa = utworzTrase21(plan.orbita), kat = plan.orbita.kat - .18, e = .857, c = plan.srodek;
  const slonce = uniform(new T.Vector3((SLONCE.x - c.x + 3e6) / 1e8, 0, 0)); slonce.value.set(Math.cos(kat + 1.1) * Math.cos(e), Math.sin(kat + 1.1) * Math.cos(e), Math.sin(e));
  const Z = await wczytajZestaw21(), t = await wczytajTor21({ trasa, platforma: kadlub && wybierzPlatforme(Z.opis, kadlub), uklad: { srodekRingu: plan.srodek, poczatek: { x: plan.srodek.x + 9e5, y: plan.srodek.y - 7e5 } }, slonce, tarcza: { x: SLONCE.x + 3e6, y: SLONCE.y + 2e6 }, zestaw: Z });
  return { t, Z, trasa, plan, slonce };
}
const { t, trasa, plan } = await tor(), S = plan.srodek, K = plan.orbita.krok;
/** Kadr gry z platformą w `s`: oko 3235 m za okrętem, 620 m nad osią (w tunelu 545). */
function kadr(q, s, { v = 0, czas = 20, obrot = 0, strop = null } = {}) {
  const g = q.trasa.poza(s, 0, 0, {}), o = q.trasa.poza(s - 3235, 0, strop ?? (s > q.trasa.sB ? 545 : 620), {}), c = q.plan.srodek, a = o.kurs + obrot;
  q.t.gracz(s, 1, g, true, v); q.t.pojazdy(czas);
  const oko = { x: o.x + c.x, y: o.y + c.y, z: o.z }; q.t.pozycja(oko, czas, true, { przod: [Math.cos(a) * .985, Math.sin(a) * .985, -.17], fov: 50, aspect: 16 / 9, wiersze: 1080 }); return oko;
}
const Q = { t, trasa, plan }, L = () => t.rozklad.L;

test('budżet: do 1,75 mln trójkątów i 42 rysunków w każdym kadrze przejazdu, na zejściu do 110, żadna lista się nie przepełnia', () => {
  let tr = 0, rys = 0, rysZ = 0, gdzie = 0;
  for (let n = trasa.start; n * K < trasa.sKorony; n += .5) for (const obrot of n % 20 ? [0] : [0, Math.PI, 1.2]) {
    kadr(Q, n * K, { obrot }); assert.equal(t.stan.brak, 0, `przęsło ${n}: brak miejsca na listach`);
    if (t.stan.trojkaty > tr) { tr = t.stan.trojkaty; gdzie = n; } if (n < 200) rysZ = Math.max(rysZ, t.stan.rysunki); else rys = Math.max(rys, t.stan.rysunki);
  }
  assert.ok(tr < 1.75e6 && tr > 5e5, `najwięcej trójkątów ${tr} przy przęśle ${gdzie}`); assert.ok(rys <= 42, `rysunki ${rys}`);
  // na zejściu każde przęsło ma własne części, a przy krawędzi miasta dochodzi czoło (cztery części, ekrany i szyby)
  assert.ok(rysZ <= 110, `rysunki na zejściu ${rysZ}`);
  // z boku i z daleka przęsła widać osobno, więc listy są najdłuższe
  for (const [bok, z] of [[4000, 1000], [30000, 9000], [80000, 20000], [900000, 400000]]) {
    const p = trasa.poza(500 * K, bok, z, {}); t.pozycja({ x: p.x + S.x, y: p.y + S.y, z: p.z }, 1, true, null); assert.equal(t.stan.brak, 0, `z boku ${bok} m`); assert.ok(t.stan.trojkaty < 2.4e6, `z boku ${bok} m: ${t.stan.trojkaty}`);
  }
});

test('poziomy: każde przęsło w kadrze ma szyny i otoczenie, a pasy progów stykają się bez dziury', () => {
  const pas = PROGI_TORU.pas;
  for (const n of [205.3, 300.1, 430.7, 800.2, 900.4, 980.9]) {
    const s = n * K; kadr(Q, s, {}); const l = L(), wg = new Map();
    const dodaj = (lista, poziom) => { for (let i = 0; i < lista.ile; i++) { const d = lista.d.subarray(i * POLA, (i + 1) * POLA), nr = Math.round((d[4] + t.rozklad.oko.s0) / K - .5); if (Math.abs(d[4] + t.rozklad.oko.s0 - (nr + .5) * K) > 1 || d[14] !== 0) continue; const k = nr + (d[15] % 8 === 3 ? ' szyny' : ' otoczenie'); if (!wg.has(k)) wg.set(k, []); wg.get(k).push([d[6], d[7], poziom]); } };
    for (const [id, q] of l.pelne) if (!id.startsWith('platforma') && !id.startsWith('statek') && !id.startsWith('rampa')) dodaj(q, 0); for (const [id, q] of l.pelneP) if (!id.startsWith('platforma') && !id.startsWith('statek') && !id.startsWith('rampa')) dodaj(q, 0);
    dodaj(l.sredni, 1); dodaj(l.sredniP, 1); dodaj(l.daleki, 2); dodaj(l.dalekiP, 2); dodaj(l.wstega, 3);
    const przed = Math.floor((s - 3235) / K); let ile = 0;
    for (let i = przed + 1; i < przed + 34; i++) for (const co of [' szyny', ' otoczenie']) {
      const p = wg.get(i + co); assert.ok(p, `przęsło ${i}${co} przy ${n}`); ile++;
      // próbki odległości na przęśle: dokładnie jedna postać albo para w pasie progu
      const d0 = Math.max(0, (i - (s - 3235) / K) * K), d1 = d0 + K;
      for (let q = 0; q <= 12; q++) {
        const d = Math.max(700, d0 + (d1 - d0) * q / 12), widac = p.filter(([a, b]) => (a === 0 || d > a * (1 - pas)) && (b >= 1e9 || d < b * (1 + pas))), pewne = p.filter(([a, b]) => (a === 0 || d >= a * (1 + pas)) && (b >= 1e9 || d <= b * (1 - pas)));
        assert.ok(widac.length > 0, `dziura w ${i}${co} przy odległości ${d | 0}`); assert.ok(pewne.length <= 1 + (new Set(p.map((x) => x[2])).size < p.length ? 1 : 0), `dwie całe postacie ${i}${co}`);
      }
    }
    assert.ok(ile > 60);
  }
});

test('położenia: przęsło, platforma i statek stoją tam, gdzie każe trasa; liczby na karcie są małe', () => {
  const s = 431.3 * K; kadr(Q, s, { czas: 77 }); const E = t.rozklad.oko, l = L();
  const sprawdz = (d, i, p, co) => { const x = d[i * POLA] + E.x0, y = d[i * POLA + 1] + E.y0; assert.ok(Math.hypot(x - p.x, y - p.y, d[i * POLA + 2] - p.z) < .5, `${co}: ${Math.hypot(x - p.x, y - p.y)}`); };
  const id = [...l.pelne].find(([k, q]) => k.startsWith('szyny') && q.ile)[1];
  for (let i = 0; i < id.ile; i++) { const sr = id.d[i * POLA + 4] + E.s0; sprawdz(id.d, i, trasa.poza(sr, 0, 0, {}, true), 'szyny'); assert.ok(Math.abs(id.d[i * POLA]) < 1e5 && Math.abs(id.d[i * POLA + 1]) < 1e5); }
  const pl = l.pelne.get('platforma-atlas').ile ? l.pelne.get('platforma-atlas') : l.pelneP.get('platforma-atlas'); assert.equal(pl.ile, 1); sprawdz(pl.d, 0, trasa.poza(s, 0, 0, {}), 'platforma gracza');
  let n = 0; for (const pas of ['wewnetrzny', 'zewnetrzny']) trasa.ruch.pojazdy(pas, 77, s - 20000, s + 20000, () => { n++; }); assert.ok(n > 1 && t.rozklad.ilePojazdow() >= n);
  // siatki stoją w grupie `RingStocznia`, która ma własny początek
  const m = t.siatki.find((q) => q.visible); assert.ok(Math.hypot(m.position.x + S.x + 9e5 - S.x - E.x0 - 0 - (S.x - S.x), 0) < 2.7e6);
  assert.ok(Math.abs(m.position.x - (E.x0 - 9e5)) < 1e-3 && Math.abs(m.position.y - (E.y0 + 7e5)) < 1e-3);
});

/** Ile egzemplarzy części o nazwie pasującej do wzoru stoi na listach, na wszystkich poziomach. */
function czesciToru(wzor) {
  const W = new Map(); for (const p of t.rozklad.rampa) W.set(p.id, p.czesc); for (const p of t.rozklad.przesla) for (const c of p.czesci) W.set(c.id, c);
  let n = 0; const pule = [new Set(), new Set()]; for (const [id, c] of W) if (wzor.test(id)) { n += L().pelne.get(id).ile + L().pelneP.get(id).ile; if (c.trojkaty[2]) for (const k of [0, 1]) pule[k].add(c.pula[k + 1][0]); }
  for (const [k, listy] of [[0, [L().sredni, L().sredniP]], [1, [L().daleki, L().dalekiP]]]) for (const q of listy) for (let m = 0; m < q.ile; m++) if (pule[k].has(q.d[m * POLA + 8])) n++; return n;
}
test('po przyjeździe do miasta B rampa z obudową zostaje w kanale: wstecz do 100 km, z góry i z boku, a tunel pod dnem widać tylko przez otwory', () => {
  const kadrWstecz = (ds, bok, z, wprzod = false) => { const s = trasa.sKorony + ds, p = trasa.poza(s, bok, 0, {}, true), a = p.kurs + (wprzod ? 0 : Math.PI), w = Math.atan2(z + 1500, Math.max(3000, ds + 6000)); t.gracz(null); t.pojazdy(30); t.pozycja({ x: p.x + S.x, y: p.y + S.y, z }, 30, true, { przod: [Math.cos(a) * Math.cos(w), Math.sin(a) * Math.cos(w), -Math.sin(w)], fov: 50, aspect: 16 / 9, wiersze: 1080 }); };
  for (const [ds, bok, z] of [[1500, 0, 300], [5000, 0, 300], [11900, 0, 300], [12100, 0, 300], [20000, 0, 300], [40000, 0, 300], [100000, 0, 300], [20000, 2600, 1800], [8000, -9000, 6000], [0, 0, 30000], [60000, 0, 60000]]) {
    kadrWstecz(ds, bok, z); const r = czesciToru(/^(rampa|szyny-rampa)/), tu = czesciToru(/^tunel/), gdzie = `${ds / 1000} km za Koroną, bok ${bok}, wysokość ${z}`; assert.ok(r > 45, `${gdzie}: rampa ma ${r} części`); assert.ok(tu <= 44, `${gdzie}: ${tu} przęseł tunelu`); if (ds < 6000) assert.ok(tu > 3, `${gdzie}: pod otworem widać tunel`); assert.ok(t.stan.trojkaty < 9e5 && t.stan.brak === 0, `${gdzie}: ${t.stan.trojkaty} trójkątów`);
  }
  kadrWstecz(20000, 0, 300, true); assert.equal(czesciToru(/^(rampa|szyny-rampa|tunel)/), 0, 'plecami do rampy nic nie kosztuje');
});

test('tunel i rampa: widać je tylko z wnętrza, z toru przed portalem i z kanału nad otworem', () => {
  const ile = () => { let n = 0; for (const [id, q] of [...L().pelne, ...L().pelneP]) if (/^tunel|^rampa/.test(id)) n += q.ile; for (const q of [L().sredni, L().sredniP, L().daleki, L().dalekiP]) for (let i = 0; i < q.ile; i++) if (Math.floor(q.d[i * POLA + 15] / 8) % 16 > 0) n++; return n; };
  const stan = (s, bok, nad) => { const p = trasa.poza(s, bok, nad, {}, true); t.gracz(null); t.pozycja({ x: p.x + S.x, y: p.y + S.y, z: p.z }, 1, true, null); return ile(); };
  assert.ok(stan(900 * K, 0, 300) > 10, 'wnętrze tunelu'); assert.ok(stan(trasa.sB - 3000, 0, 500) > 5, 'przed portalem');
  stan(900 * K, 0, 8000); assert.equal(czesciToru(/^tunel/), 0, 'nad miastem tunelu nie ma'); assert.equal(stan(930 * K, 60000, 0), 0, 'z kosmosu'); assert.equal(stan(300 * K, 0, 300), 0, 'daleko na torze');
  const p = trasa.poza(trasa.sKorony - 4000, 0, 500, {}); t.pozycja({ x: p.x + S.x, y: p.y + S.y, z: p.z }, 1, true, null); let ramp = 0; for (const [id, q] of L().pelne) if (id === 'szyny-rampa') ramp = q.ile; assert.ok(ramp > 4, 'rampa z kanału ' + ramp);
});

test('rampa: ta sama z Blendera pasuje do długości na Planecie 21 i na Ziemi', async () => {
  for (const [nazwa, R] of Object.entries(PLANETY)) {
    const q = R === PLANETY['Planeta 21'] ? Q : await tor(R), r = q.t.rozklad, el = r.rampa.filter((e) => e.id === 'szyny-rampa'), dl = q.trasa.sKorony - q.trasa.sRampy;
    assert.ok(Math.abs(r.stosunek - dl / 13835.4) < 1e-4, nazwa + ' ' + r.stosunek);
    // szyna biegnie przez Koronę i kończy się dopiero pod miastem, za zjazdem pustych platform
    const koniec = el.at(-1).s + 236.5 * r.stosunek; assert.ok(koniec > q.trasa.sPustych + 8000 && koniec < q.trasa.sPustych + 10000, `${nazwa}: szyna kończy się ${koniec - q.trasa.sPustych} m za zjazdem`);
    const ramy = r.rampa.filter((e) => e.id === 'rampa-wylot'); assert.equal(ramy.length, 2); assert.ok(Math.abs(ramy[0].s + ramy[1].s - 2 * q.trasa.sKorony) < .01 && Math.abs(ramy[1].kurs - ramy[0].kurs) > 3, 'obramienie drugiego otworu to odbicie pierwszego');
    for (const e of el) assert.ok(Math.abs(e.dz - (q.trasa.osPustej(e.s, {}).z - Z_TORU)) < .01);
    for (let i = 1; i < el.length; i++) assert.ok(Math.abs(el[i].s - el[i - 1].s - 473 * r.stosunek) < .05, 'styk odcinków rampy');
    // podpory sięgają od posadzki do spodu skrzyni
    for (const e of r.rampa.filter((x) => x.id === 'rampa-podpora')) { const os = q.trasa.osPustej(e.s, {}); assert.ok(Math.abs(Z_TORU + e.z + e.skala - (os.z - 735)) < .01); }
    // wzór osi w shaderze liczy od tych dwóch liczb: początek rampy względem początku list i jej długość
    kadr(q, q.trasa.sKorony - 9000); assert.ok(Math.abs(q.t.uniformy.rampa.value.x - (q.trasa.sRampy - r.oko.s0)) < 1e-3 && Math.abs(q.t.uniformy.rampa.value.y - dl) < 1e-3, nazwa + ': oś rampy na karcie');
    if (q !== Q) q.t.dispose();
  }
});

test('fala światła: wzór z fala.py, prędkość wygasza podziałkę cewek, a nie sam blask', () => {
  const F = t.rozklad.stan && JSON.parse(readFileSync(new URL('../assets/terra-nova/tor21/tor21.json', import.meta.url))).fala, A = F.moc.atlas;
  const blisko = (a, b) => assert.ok(Math.abs(a - b) < 2e-3, `${a} ≠ ${b}`);
  blisko(jasnoscFali(F, A, 0, 850), 1); blisko(jasnoscFali(F, A, 697, 850), 1);
  // te same punkty policzone wzorem z Pythona: exp(−u^1,25 · 1,15), u = (|x| − 697) / zasięg
  blisko(jasnoscFali(F, A, 2597, 850), Math.exp(-1.15)); blisko(jasnoscFali(F, A, -2197, 850), Math.exp(-1.15)); assert.equal(jasnoscFali(F, A, 9000, 850), 0); assert.ok(jasnoscFali(F, A, 2000, 850) > jasnoscFali(F, A, -2000, 850));
  kadr(Q, 400 * K, { v: 0 }); assert.equal(t.uniformy.rytm.value.x, 0); kadr(Q, 400 * K, { v: 30000 }); assert.equal(t.uniformy.rytm.value.x, 1); assert.equal(t.uniformy.rytm.value.y, 1); assert.equal(t.uniformy.rytm.value.z, 1);
  kadr(Q, 400 * K, { v: 600 }); assert.equal(t.uniformy.rytm.value.z, 0);
  // wsporniki Akweduktu co 631 m gasną przy 30 km/s, a rzadsze i stojące w miejscu zostają
  const wsporniki = (n, v) => { kadr(Q, n * K, { v }); let m = 0; for (const [id, q] of L().pelne) if (/^akwedukt-przeslo|^struna-przeslo/.test(id)) for (let i = 0; i < q.ile; i++) m = Math.max(m, q.d[i * POLA + 13]); return m; };
  assert.ok(wsporniki(800, 30000) > .2 && wsporniki(800, 30000) < .495); assert.equal(wsporniki(800, 0), 0); assert.ok(wsporniki(300, 30000) < .05);
  // każda platforma w zasięgu ma światło na swoim pasie
  kadr(Q, 400 * K, { czas: 33 }); const pasy = new Set(); for (let i = 0; i < L().swiatlo.ile; i++) if (L().swiatlo.d[i * POLA + 15] === 0) pasy.add(L().swiatlo.d[i * POLA + 14]); assert.deepEqual([...pasy].sort(), [0, .5, 1]);
});

test('cień Słońca: każde otoczenie ma własny rzut, Słońce świeci zza rufy na całym odkrytym torze', () => {
  const r = t.uniformy.rzuty.array; assert.ok(r.length > 20);
  for (const v of r) assert.ok(v.x < -.4 && v.x > -1.4 && Math.abs(v.y) < 1, `rzut ${v.x.toFixed(2)}, ${v.y.toFixed(2)}`);      // mapa cienia pyta tylko własne i poprzednie przęsło
  assert.ok(Math.max(...r.map((v) => v.y)) - Math.min(...r.map((v) => v.y)) > .05, 'kierunek zmienia się wzdłuż toru');
});

test('geometria: normalna w puli, cień płyty, wstęga i linie tunelu', () => {
  const zla = []; for (const n of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-.6, .48, -.64], [.3, -.9, .316]]) {
    const w = spakujNormalna(...n), u = Math.floor(w / 2048) / 2047 * 2 - 1, v = (w % 2048) / 2047 * 2 - 1, z = 1 - Math.abs(u) - Math.abs(v), q = Math.max(-z, 0), m = [u - (u >= 0 ? q : -q), v - (v >= 0 ? q : -q), z], d = Math.hypot(...m);
    if (m.reduce((a, x, i) => a + x / d * n[i], 0) < .9995) zla.push([n, m]);
  } assert.deepEqual(zla, []);
  const plyta = (z, x0, x1, y0, y1, kod = 0) => ({ pos: Float32Array.from([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z]), nor: Int16Array.from({ length: 16 }, (_, i) => (i % 4 === 2 ? 32767 : 0)), kol: Uint16Array.from({ length: 16 }, (_, i) => (i % 4 === 3 ? Math.round(kod * 65535) : 30000)), idx: Uint16Array.from([0, 1, 2, 0, 2, 3]) });
  const sx = -.8, sy = .34, mapa = mapaCienia([plyta(500, -200, 200, -300, 300)], sx, sy);
  assert.equal(slonceZMapy(mapa, sx, sy, 0 - sx * 500, -sy * 500, 0), 0, 'pod płytą, na promieniu Słońca'); assert.equal(slonceZMapy(mapa, sx, sy, 0, 0, 600), 1, 'nad płytą'); assert.equal(slonceZMapy(mapa, sx, sy, -700, 0, 0), 1, 'obok');
  assert.ok(mapa.some((v) => v === 500) && mapa.length === CIEN.nx * CIEN.ny);
  const z = zbudujPule([{ klucz: 'a', g: plyta(1, 0, 1, 0, 1) }, { klucz: 'b', g: plyta(2, 0, 1, 0, 1, .35) }]); assert.deepEqual(z.zakres, { a: [0, 6], b: [6, 6] }); assert.equal(z.a[6 * 4 + 2], 2); assert.equal(z.b[6 * 2 + 1] >>> 16 & 255, Math.round(.35 * 255)); assert.equal(z.b[6 * 2 + 1] >>> 24, 0);
  // łuna lamp z czwartej składowej normalnej: tylko dla części, które ją mają; pierwiastek, więc ćwierć zakresu to pół skali
  const zLuna = plyta(1, 0, 1, 0, 1); zLuna.nor = zLuna.nor.slice(); for (let i = 3; i < zLuna.nor.length; i += 4) zLuna.nor[i] = Math.round(32767 / 4); assert.equal(zbudujPule([{ klucz: 'a', g: zLuna, luna: true }]).b[1] >>> 24, 128); assert.equal(zbudujPule([{ klucz: 'a', g: zLuna }]).b[1] >>> 24, 0);
  const ws = wstega([plyta(0, -946, 946, -500, 500)]); assert.ok(ws.trojkaty >= 20 && ws.trojkaty < 60 && ws.pos.every(Number.isFinite));
  const lin = linieTunelu([plyta(700, -946, 946, -20, 20, .85), plyta(-700, -946, 946, -2000, 2000)]); assert.equal(lin.linie.length, 1); assert.ok(Math.abs(lin.linie[0].szer - 40) < .1 && Math.abs(lin.linie[0].z - 700) < 1 && lin.tlo[0] > 0);
  assert.equal(mocKodu(.35), 0); assert.ok(Math.abs(mocKodu(1) - 2.94) < 1e-9);
});

test('statki na pasach: kadłuby w trzech poziomach stoi w uchwytach swoich platform', async () => {
  const Z = await wczytajZestaw21(); assert.ok(Z.statki, 'assets/terra-nova/tor21-statki');
  for (const [nazwa, q] of Object.entries(Z.opis.statki)) {
    if (nazwa === 'atlas') continue; const c = Z.czesci.get('statek-' + nazwa), p = Z.czesci.get('platforma-' + nazwa) ?? Z.czesci.get(`platforma-${nazwa}-pod-prad`), duzy = STATKI_WIELKIE.includes(nazwa);
    assert.ok(c.poziomy[0].trojkaty > 8000 && c.poziomy[1].trojkaty <= (duzy ? 9000 : 4800) && c.poziomy[2].trojkaty > 100 && c.poziomy[2].trojkaty <= (duzy ? 720 : 300), nazwa + ': ' + c.poziomy.map((g) => g.trojkaty));
    for (const [i, g] of c.poziomy.entries()) for (let k = 0; k < 6; k++) { const ma = g.pudlo[k] + (k % 3 === 2 ? q.nad_osia : 0), cel = (k < 3 ? q.lo : q.hi)[k % 3], luz = [duzy ? 16 : 10, 36, .12 * (q.hi[0] - q.lo[0])][i];      // maszty i anteny gubią się przy odchudzaniu
      assert.ok(Math.abs(ma - cel) < luz, `${nazwa}, poziom ${i}, oś ${k}: ${ma} zamiast ${cel}`); }
    assert.ok(q.lo[2] > p.poziomy[0].pudlo[2] && q.lo[2] < p.poziomy[0].pudlo[5], nazwa + ' leży w siodle platformy');
  }
});

test('jacht gracza: własna płaszczka na dolnej szynie, otwierają się tylko jej palce, cień, światło i pudło mają jej rozmiar', async () => {
  const q = await tor(PLANETY['Planeta 21'], { dl: 444, pol: 92.6, dno: -45.64 }), r = q.t.rozklad, s = 214.5 * K, pod = -199;
  const g = q.trasa.poza(s, 0, pod, {}), o = q.trasa.poza(s - 1070, 0, -80, {}), oko = { x: o.x + S.x, y: o.y + S.y, z: o.z };
  q.t.gracz(s, .5, g, true, 0); q.t.pojazdy(20); q.t.pozycja(oko, 20, true, { przod: [Math.cos(o.kurs) * .985, Math.sin(o.kurs) * .985, -.17], fov: 50, aspect: 16 / 9, wiersze: 1080 });
  const l = r.L, moje = []; for (const id of ['platforma-atlas', 'platforma-jacht']) for (const w of [l.pelne.get(id), l.pelneP.get(id)]) for (let i = 0; i < w.ile; i++) if (Math.abs(w.d[i * POLA + 14]) < 1) moje.push([id, w.d[i * POLA + 2]]);
  assert.equal(moje.length, 1); assert.equal(moje[0][0], 'platforma-jacht'); assert.ok(Math.abs(moje[0][1] - Z_TORU - pod) < .01);
  // palce: siedem, każdy z zawiasem w swoim gnieździe; po otwarciu żaden nie zostaje nad pokładem
  const W = q.Z.czesci.get('platforma-jacht').poziomy[0], U = q.t.uniformy; assert.equal(q.t.stan.palce, 7); assert.equal(t.stan.palce, 9);
  let zamkniete = 1e9, otwarte = 1e9; const zawiasy = new Set(), a = .52, dno = q.Z.opis.statki.jacht.lo[2];
  for (let i = 0; i < W.n; i++) { const n4 = W.nor[i * 4 + 3] / 32767; if (!n4) continue; const st = Math.sign(n4), y = Math.abs(W.pos[i * 3 + 1]), z = W.pos[i * 3 + 2], h = Math.abs(n4) * ZAWIAS, hz = st > 0 ? U.uchwyt.value.x : U.uchwyt.value.y; zawiasy.add(n4);
    if (z > dno) zamkniete = Math.min(zamkniete, y); if ((z - hz) * Math.cos(a) - (y - h) * Math.sin(a) + hz > dno) otwarte = Math.min(otwarte, (y - h) * Math.cos(a) + (z - hz) * Math.sin(a) + h); }
  assert.equal(zawiasy.size, 7); assert.ok(zamkniete < 45 && otwarte > 80, `najbliżej osi ${zamkniete.toFixed(0)} → ${otwarte.toFixed(0)} m`);
  assert.ok(U.otwarcie.value > .2 && q.Z.czesci.get('platforma-liniowiec').poziomy[0].nor.every((v, i) => i % 4 < 3 || !v), 'inne platformy bez znaków');
  // światło cewek sięga najwyżej 3 km od jachtu (Atlas: ponad 5), cień i pudło rozmycia mają wymiar płaszczki
  let dal = 0; for (let i = 0; i < l.swiatlo.ile; i++) { const d = l.swiatlo.d.subarray(i * POLA, (i + 1) * POLA); if (d[15] === 0 && d[14] === 0) dal = Math.max(dal, d[6] * .82 + Math.max(d[7], d[10]) * 2.9); } assert.ok(dal > 1500 && dal < 3000, `fala ${dal}`);
  assert.ok(Math.abs(U.gracz.value.z - 213.4) < 1 && Math.abs(U.gracz.value.w - pod) < .01 && U.cienie.a.array[0].z < 260 && U.cienie.b.array[0].x < -440);
  const pudla = []; q.t.bryly({ bryla: (x, y, z, M, hx, hy, hz) => pudla.push([x - S.x - g.x, y - S.y - g.y, z - g.z, hx, hy, hz]) }, 0); assert.ok(Math.hypot(...pudla[0].slice(0, 3)) < 190 && pudla[0][3] < 290 && pudla[0][4] < 175 && pudla[0][5] < 72);
  q.t.dispose();
});

// ── Karta na niby ──
const A = atrapaGpu(), renderer = new T.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init(); renderer.highPrecision = true;
const potoki = []; for (const k of ['createRenderPipeline', 'createRenderPipelineAsync']) { const f = A.device[k]; A.device[k] = (d) => { potoki.push(d); return f(d); }; }

test('materiały: WGSL się buduje, mieści w limitach karty i nie czyta planu miasta ani zmiennych spoza gałęzi', () => {
  const kody = new Map(); kadr(Q, 975 * K);
  for (const m of new Map(t.siatki.map((q) => [q.material, q])).values()) {
    const b = renderer.backend.createNodeBuilder(m, renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build();
    const v = b.vertexShader, f = b.fragmentShader, n = m.material.name; kody.set(n, f);
    assert.ok(!/ring21Gi|latarnie21|mapaMiasta/.test(v + f), n + ': plan miasta'); assert.ok(!/\bNaN\b|\bInfinity\b|undefined/.test(v + f), n);
    for (const kod of [v, f]) { assert.ok((kod.match(/var<uniform>/g) || []).length <= 12, n + ': bufory uniformów'); assert.ok((kod.match(/var<storage/g) || []).length <= 8, n + ': bufory'); }
    const atrybuty = new Set(b.getAttributesArray().map((a) => a.name)); assert.ok(atrybuty.size <= 8, `${n}: ${[...atrybuty]}`);
  }
  assert.equal(kody.size, 8, [...kody.keys()].join(', ')); assert.ok(kody.get('Tor TN / pełne, próg').includes('discard') && !kody.get('Tor TN / pełne').includes('discard'), 'odrzucanie pikseli tylko w listach progu');
});

test('drzewa: stoją tylko na pełnych przęsłach, do ich progu, a na listę trafia zakres miejsc części', () => {
  kadr(Q, 200.5 * K); const d = L().drzewa; assert.ok(d.ile >= 4 && d.ile < 20 && t.stan.drzewa > 8000 && t.stan.drzewa < 45000, `${d.ile} przęseł, ${t.stan.drzewa} drzew`);
  for (let i = 0; i < d.ile; i++) { const q = d.d.subarray(i * POLA, i * POLA + POLA); assert.ok(q[9] > 0 && q[7] > 5000 && q[7] < 40000, `zakres ${q[8]}, ${q[9]}, próg ${q[7]}`); }
  kadr(Q, 300 * K); assert.equal(L().drzewa.ile, 0, 'Struna nie ma drzew');
});

test('rysunek na atrapie: po rozgrzewce żaden kadr przejazdu nie tworzy pipeline’u, bufory bez pełnej wysyłki', () => {
  const scena = new T.Scene(), grupa = new T.Group(), kam = new T.PerspectiveCamera(50, 16 / 9, 300, 1e7); grupa.position.set(S.x + 9e5, S.y - 7e5, 0); grupa.add(...t.siatki); scena.add(grupa); kam.up.set(0, 0, 1);
  for (const m of t.siatki) { m.visible = true; WARIANT_INSTANCJI.apply(m); for (const [n, a] of Object.entries(m.geometry.attributes)) assert.notEqual((a.data ?? a).usage, T.DynamicDrawUsage, m.name + ' ' + n); }
  kam.position.set(S.x + 6e6, S.y, 0); kam.updateMatrixWorld(true); renderer.render(scena, kam); const poRozgrzewce = potoki.length; assert.ok(poRozgrzewce > 0 && poRozgrzewce < 20, 'pipeline’y rozgrzewki ' + poRozgrzewce);
  for (const n of [195, 238.5, 300, 397.5, 430, 508.8, 746.2, 800, 857.9, 900, 972.3, 990, 1000, 1003]) { const o = kadr(Q, n * K, { czas: n }); kam.position.set(o.x, o.y, o.z); kam.updateMatrixWorld(true); grupa.updateMatrixWorld(true); renderer.render(scena, kam); }
  assert.equal(potoki.length, poRozgrzewce, 'pipeline w biegu'); assert.deepEqual(A.zle, []);
});

test('goście pasa głównego (kolejka w wyrzutni): platforma i statek na swojej wysokości, własny cień i pudło, budżet kadru; bez gości nic się nie zmienia', () => {
  const G = t.rozklad.goscie, licz = (l) => { const w = []; for (let i = 0; i < l.ile; i++) { const d = l.d.subarray(i * POLA, (i + 1) * POLA); w.push({ s: d[4] + t.rozklad.oko.s0, z: d[2], kat: d[5], bok: d[14] }); } return w; };
  const s0 = 158.4672 * K, kadrStacji = () => kadr(Q, s0 + 2600, { czas: 5, strop: 900 });
  kadrStacji(); const bez = { r: t.stan.rysunki, tr: t.stan.trojkaty, ile: t.rozklad.ilePojazdow() };
  const rodzaje = ['liniowiec', 'jacht', 'kurier', 'niszczyciel', 'fregata'];
  rodzaje.forEach((rodzaj, i) => G.push({ rodzaj, s: s0 + 900 + i * 500, y: i === 3 ? 770 : 0, z: -199 - (i === 4 ? 650 : 0), kat: i === 4 ? .2 : 0, v: i === 0 ? 1200 : 0, swieci: i === 0 }));
  kadrStacji(); assert.equal(t.stan.brak, 0); assert.ok(t.rozklad.ilePojazdow() === bez.ile + 5); assert.ok(t.stan.rysunki <= 110 && t.stan.trojkaty < 1.75e6, `${t.stan.rysunki} rysunków, ${t.stan.trojkaty} trójkątów`);
  const wszystkie = (id) => [L().pelne.get(id), L().pelneP.get(id)].flatMap(licz).filter((q) => q.z > -2000);
  for (const [i, rodzaj] of rodzaje.entries()) {
    const p = wszystkie('platforma-' + rodzaj), st = wszystkie('statek-' + rodzaj); assert.ok(p.length === 1 && st.length === 1, `${rodzaj}: ${p.length} platform, ${st.length} statków`);
    assert.ok(Math.abs(p[0].s - G[i].s) < 2 && Math.abs(p[0].z - G[i].z) < .01 && Math.abs(p[0].kat - G[i].kat) < 1e-6 && Math.abs(p[0].bok - (G[i].y || 2)) < .01, rodzaj); assert.ok(st[0].z < p[0].z - 40, 'statek leży w siodle platformy');
  }
  const pudla = []; t.bryly({ bryla: (x, y, z, M, hx, hy, hz, vx, vy) => pudla.push({ z, v: Math.hypot(vx, vy) }) }); assert.ok(pudla.some((q) => Math.abs(q.v - 1200) < 1 && q.z > -600), 'ruszający statek ma własne pudło rozmycia');
  G.length = 0; kadrStacji(); assert.deepEqual({ r: t.stan.rysunki, tr: t.stan.trojkaty, ile: t.rozklad.ilePojazdow() }, bez);
});

test('klatka bez alokacji i bez pracy, gdy toru nie widać; rozmycie dostaje pudła z prędkościami', async () => {
  const oko = kadr(Q, 420 * K, { v: 30000 }), cam = { przod: [0, 0, -1], fov: 50, aspect: 1.7, wiersze: 1080 }, g = trasa.poza(420 * K, 0, 0, {}); let czas = 50;
  const klatka = () => { czas += 1 / 60; t.gracz(420 * K, 1, g, true, 30000); t.pojazdy(czas); t.pozycja(oko, czas, true, cam); }; for (let i = 0; i < 300; i++) klatka();
  const bajty = await untilSteady(() => allocatedBytes(klatka, 200) / 200, (b) => b < 1200, { warm: () => { for (let i = 0; i < 200; i++) klatka(); } }); assert.ok(bajty < 1200, `${bajty | 0} B na klatkę`);      // garść liczb; obiekt na przęsło albo sklejany napis to od razu 3–35 kB
  kadr(Q, 420 * K, { v: 30000, czas: 50 }); const pudla = []; t.bryly({ bryla: (x, y, z, M, hx, hy, hz, vx, vy, vz, ja) => pudla.push({ x, y, z, v: Math.hypot(vx, vy, vz), hx, ja: !!ja }) });
  assert.ok(pudla.length > 1 && pudla.length <= 13 && pudla[0].ja && Math.abs(pudla[0].v - 30000) < 1 && pudla.slice(1).every((p) => !p.ja && p.v > 12000 && p.v < 100000), JSON.stringify(pudla.slice(0, 3)));
  // prędkość pudła to prawdziwa prędkość statku na jego pasie
  t.pojazdy(50); const przed = t.rozklad.pojazdy.slice(0, t.rozklad.ilePojazdow()).map((p) => ({ ...p })); kadr(Q, 420 * K, { v: 30000, czas: 50 + 1 / 60 });
  for (const p of t.rozklad.pojazdy.slice(0, t.rozklad.ilePojazdow())) { const q = przed.find((w) => w.pas === p.pas && w.rodzaj === p.rodzaj && Math.abs(w.s - p.s) < 2500); if (q) assert.ok(Math.abs(Math.abs(p.s - q.s) * 60 - p.v) < 400, `${p.rodzaj}: ${(p.s - q.s) * 60} i ${p.v}`); }
  assert.ok(Math.hypot(pudla[0].x - g.x - S.x, pudla[0].y - g.y - S.y, pudla[0].z - g.z) < 260);
  t.pozycja({ x: S.x + 9e6, y: S.y, z: 0 }, 60, false, null); assert.equal(t.stan.rysunki, 0); assert.ok(t.siatki.every((m) => !m.visible));
});

test('czoła miast: każda część ma w każdej odległości dokładnie jeden poziom (albo parę w pasie progu), drzewa jadą blokami przy pełnym modelu', () => {
  const E = t.rozklad, P = PROGI_TORU, brama = E.czola[0], klif = E.czola[1]; assert.deepEqual([brama.nazwa, klif.nazwa, klif.wTunel], ['brama', 'klif', true]);
  for (const [f, znak] of [[brama, 1], [klif, -1]]) for (const d of [3000, 9000, 24000, 60000, 150000, 290000, 600000, 2500000]) {
    const p = trasa.poza(f.s + znak * d, 0, 900, {}, true); t.gracz(null); t.pozycja({ x: p.x + S.x, y: p.y + S.y, z: p.z + 3600 }, 5, true, { przod: [Math.cos(p.kurs) * -znak, Math.sin(p.kurs) * -znak, 0], fov: 100, aspect: 16 / 9, wiersze: 1080 }); assert.equal(t.stan.brak, 0, `${f.nazwa} z ${d} m`);
    for (const { c } of f.czesci) {
      const l = c.lCzola, zakresy = [c.pelne, c.pelneP, l.srednie, l.dalekie].flatMap((q) => Array.from({ length: q.ile }, (_, i) => [q.d[i * POLA + 6], q.d[i * POLA + 7]])).sort((a, b) => a[0] - b[0]);
      assert.ok(zakresy.length >= 1 && zakresy.length <= 3, `${f.nazwa} z ${d} m: ${zakresy.length}`); assert.equal(zakresy[0][0], 0); assert.ok(zakresy.at(-1)[1] >= 1e9); for (let i = 1; i < zakresy.length; i++) assert.equal(zakresy[i][0], zakresy[i - 1][1], 'progi stykają się');
    }
    const drzew = L().drzewa.ile; assert.ok(d < 20000 ? drzew > 4 : d < 60000 || drzew < 40, `${f.nazwa} z ${d} m: bloków drzew ${drzew}`);
  }
  // z głębi tunelu widać portal, ale nie skrzydła Klifu
  kadr(Q, 900 * K, { obrot: Math.PI }); assert.deepEqual(klif.czesci.map((e) => e.c.pelne.ile + e.c.pelneP.ile + e.c.lCzola.srednie.ile > 0), [false, false, true, false]); assert.ok(P.czoloKoniec > P.czoloSrednie);
});

test('cień czoła: mapa głębi od Słońca zasłania to, co stoi za bryłą, a jej lica nie', () => {
  // mur 400 × 8000 × 3000 m stoi 2 km przed ścianą; Słońce świeci poziomo wzdłuż toru zza pleców (−X) i trochę z góry
  const pudlo = (x0, x1, y0, y1, z0, z1) => { const pos = [], idx = []; for (let i = 0; i < 8; i++) pos.push(i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0); for (const [a, b, c, d] of [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]]) idx.push(a, b, c, a, c, d); return { pos: Float32Array.from(pos), idx: Uint16Array.from(idx), pudlo: [x0, y0, z0, x1, y1, z1] }; };
  const Ls = [-.9, 0, .436];
  const slonce = (m, p) => { const i = Math.floor(p[0] * m.v[0] + p[1] * m.v[1] + p[2] * m.v[2] + m.v[3]), j = Math.floor(p[0] * m.u[0] + p[1] * m.u[1] + p[2] * m.u[2] + m.u[3]); assert.ok(i >= 0 && j >= 0 && i < CIEN.nx && j < CIEN.ny); return p[0] * Ls[0] + p[1] * Ls[1] + p[2] * Ls[2] > T.DataUtils.fromHalfFloat(m.dane[j * CIEN.nx + i]) - 90; };
  const N = mapyCzola([pudlo(-2400, -2000, -4000, 4000, 0, 3000), pudlo(0, 200, -20000, 12000, -2000, 9000)], Ls, T.DataUtils.toHalfFloat);
  for (const [k, m] of N.entries()) {
    const y = k ? 9000 : 5000; assert.equal(slonce(m, [0, 0, 1000]), false, 'ściana za murem w cieniu'); assert.equal(slonce(m, [0, y, 1000]), true, 'obok muru w Słońcu'); assert.equal(slonce(m, [0, 0, 4500]), true, 'nad cieniem muru w Słońcu'); assert.equal(slonce(m, [-2400, 0, 1500]), true, 'lico muru w Słońcu');
  }
});

test('objazd wyrzutni: szlaki kanału miasta A odchodzą w górę i od planety, przez jarzma nie leci nic; bez przerwy bez zmian', () => {
  const o = { ...plan.orbita, przerwa: { od: 160, do: 858 } }, w = {}; let g0 = 0, b0 = 0;
  for (let n = 140; n < 156.39; n += .02) {
    assert.ok(objazdWyrzutni21(o, n * K, -705, w), `przęsło ${n}`); if (n < 146) assert.deepEqual(w, { bok: 0, gora: 0, kurs: 0 });
    assert.ok(w.gora >= g0 - 1e-9 && w.bok >= b0 - 1e-9 && w.gora - g0 < 45 && w.bok - b0 < 100, 'bez skoku'); g0 = w.gora; b0 = w.bok; if (w.bok > 200) assert.ok(w.gora > 2300, 'dopiero nad dokami w bok');
  }
  assert.ok(b0 > 13000 && w.kurs > .9 && w.kurs < 1.25);
  for (let n = 156.5; n < 159.95; n += .1) assert.equal(objazdWyrzutni21(o, n * K + o.obwod, 503, w), false);
  assert.equal(objazdWyrzutni21(o, 158 * K, 5000, w), true, 'ruch poza kanałem zostaje'); assert.equal(objazdWyrzutni21({ ...o, przerwa: null }, 158 * K, 503, w), true); assert.equal(w.gora, 0);
});
