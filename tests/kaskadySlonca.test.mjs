// Kaskady cienia Słońca (`src/game/slonce/kaskady.js`, `src/3d/slonce/kaskadySlonca.js`) i cienie portu ringu (`cienPortu21.js`) bez karty:
// harmonogram okien, prawdziwy WGSL kernela i odczytu na znanej bryle, pipeline'y w locie, cień dachu tarasu, materiały ringu.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three/webgpu';
import { Fn, float, instanceIndex, storage, textureStore, uniform, uvec2, vec3, vec4 } from 'three/tsl';
import { KASKADY, POL_CZYTANE, kaskady, osieSlonca, sredniaWidocznosc } from '../src/game/slonce/kaskady.js';
import { kaskadySlonca } from '../src/3d/slonce/kaskadySlonca.js';
import { RING_PORTU, cienPortu21, cienRinguNaOkret, rzucajacyPortu, slonceRingu } from '../src/3d/ringStocznia/cienPortu21.js';
import { ZRODLA, ustawSwiatloZrodel } from '../src/3d/swiatloZrodel.js';
import { swiatloPortu } from '../src/3d/swiatloKanalu.js';
import { cienPortuCpu, DACH_BRAMY } from '../src/game/ringStocznia/cienPortuCpu.js';
import { lukBramy21 } from '../src/game/ringStocznia/bramy21.js';
import { PLAN_TN } from '../src/game/ringStocznia/dzielnice21.js';
import { SLONCE_TARASU, slonceTarasu, slonceTarasuCpu } from '../src/3d/ringStocznia/cienTarasu21.js';
import { ustawPlanOka } from '../src/3d/ringStocznia/miejscePlanu.js';
import { zgiecie21 } from '../src/game/ringStocznia/dzielnice21.js';
import { siatkiPortowC, wczytajPortyC } from '../src/3d/ringStocznia/portyC.js';
import { BARWY_STOCZNI, daneInstancji, geometria } from '../src/3d/ringStocznia/klockiStoczni3D.js';
import { allocatedBytes, untilSteady } from './helpers/alokacje.mjs';
import { miastoGry, rendererAtrapy, ring } from './helpers/cienSlonca21.mjs';
import { BOK_KASKAD, kaskadyNaProcesorze } from './helpers/kaskady.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { DLUGI } from './helpers/dlugie.mjs';

const { BOK: N, POZIOMY, WARSTW, LUZ, BRZEG } = KASKADY, ILE = POZIOMY.length;
const jednostkowy = (x, y, z) => { const l = Math.hypot(x, y, z); return { x: x / l, y: y / l, z: z / l }; };
const SLONCE = jednostkowy(.35, .55, .76);
const G = await rendererAtrapy();

/** Pętla klatek: lot z prędkością `v` wzdłuż `kier`; `co(H, klatka, praca)` po każdym kroku. Praca kończy się w tej samej klatce, jak na karcie. */
function lot(H, { klatek, v, kier = [0, -1, 0], dt = 1 / 60, start = [6.4e6, 1.1e6, 900], slonce = SLONCE, odl = 5000, wolno = true, rysunkow = 40, co = null }) {
  const oko = { x: start[0], y: start[1], z: start[2] }, przod = kier;
  for (let k = 0; k < klatek; k++) {
    let z = H.krok(oko, przod, odl, slonce, k ? dt : 0, wolno), n = 0;
    for (; z; z = H.wSkoku ? H.nastepna() : null) { n++; if (z.faza === 'rysunek' && z.pierwszy) z.rysunkow = rysunkow; if (z.faza === 'wypiek') H.zamknij(); }
    co?.(H, k, n, oko);
    oko.x += kier[0] * v * dt; oko.y += kier[1] * v * dt; oko.z += kier[2] * v * dt;
  }
  return oko;
}

test('Kaskady: czytany prostokąt leży zawsze w policzonym oknie, naraz liczy się jeden poziom, a szybki lot gasi te, które nie nadążają', () => {
  for (const v of [0, 60, 500, 900, 3000, 12000]) {
    const H = kaskady(); let zajetych = 0, okna = H.stan.map(() => null), wymian = 0;
    lot(H, { klatek: 900, v, co(h, k, n, oko) {
      assert.ok(k === 0 || n <= 1, `klatka ${k}: ${n} porcji`); if (n) zajetych++;
      const warstwy = h.stan.map((s) => s.okno.warstwa); assert.equal(new Set(warstwy).size, ILE); assert.ok(Math.max(...warstwy) < WARSTW);
      for (const s of h.stan) {
        if (s.okno.jest && s.okno !== okna[s.nr]) { okna[s.nr] = s.okno; wymian++; }
        if (!(s.moc > 0)) continue;
        assert.ok(s.okno.jest, `poziom ${s.nr} świeci bez mapy`);
        // brzeg czytanego prostokąta z zapasem na filtr
        assert.ok(s.u - POL_CZYTANE >= BRZEG && s.u + POL_CZYTANE <= N - BRZEG && s.v - POL_CZYTANE >= BRZEG && s.v + POL_CZYTANE <= N - BRZEG, `poziom ${s.nr}: ${s.u}, ${s.v}`);
        // prostokąt idzie za okiem: póki poziom nadąża, okno się nie zatrzymuje na granicy luzu
        if (v <= KASKADY.PREDKOSC[s.nr] * .9 && k > 300) assert.ok(s.odjazd < 1, `poziom ${s.nr} przy ${v} m/s odjechał o ${s.odjazd}`);
        const O = s.okno.osie, od = Math.hypot(...[0, 3].map((q) => ((oko.x * O[q] + oko.y * O[q + 1] + oko.z * O[q + 2]) - (q ? s.okno.v0 : s.okno.u0)) / s.e - N / 2));
        assert.ok(od < N, `poziom ${s.nr}: okno ${od} teksli od oka`);
      }
      if (k > 60) h.stan.forEach((s) => assert.equal(s.moc > 0, v <= KASKADY.PREDKOSC[s.nr], `poziom ${s.nr} przy ${v} m/s`));
    } });
    if (!v) assert.equal(wymian, ILE, 'na postoju nic się nie liczy drugi raz');
    if (v === 500) assert.ok(zajetych < 400 && zajetych > 20, `${zajetych} zajętych klatek z 900`);
  }
});

test('Kaskady: krata teksli stoi przy przesuwaniu okna, obrót Słońca i zmiana brył liczą poziomy od nowa, a dawna treść zostaje do wymiany', () => {
  const H = kaskady(), oko = lot(H, { klatek: 90, v: 0 }), O0 = Array.from(H.stan[0].okno.osie), u0 = H.stan[0].okno.u0;
  lot(H, { klatek: 200, v: 400, start: [oko.x, oko.y, oko.z] });
  assert.notEqual(H.stan[0].okno.u0, u0); assert.deepEqual(Array.from(H.stan[0].okno.osie), O0);
  assert.equal(Math.abs((H.stan[0].okno.u0 - u0) / POZIOMY[0] % 1), 0, 'przesunięcie o całe teksele');
  for (const co of ['bryły', 'Słońce']) {
    const przed = H.stan.map((s) => s.okno); if (co === 'bryły') H.uniewaznij(1);
    let n = 0; const o = { x: oko.x, y: oko.y - 1300, z: oko.z };
    for (let k = 0; k < 120; k++) { const z = H.krok(o, [0, -1, 0], 5000, co === 'bryły' ? SLONCE : jednostkowy(.36, .55, .76), 1 / 60); if (z) { n++; if (z.pierwszy) z.rysunkow = 40; if (z.faza === 'wypiek') H.zamknij(); } H.stan.forEach((s) => assert.ok(s.okno.jest)); }
    const nowych = H.stan.filter((s, l) => s.okno !== przed[l]).length;
    assert.ok(co === 'bryły' ? nowych >= 2 : nowych === ILE, `${co}: ${nowych}`); assert.ok(n > 5);
  }
  // Zajęte klatki odkładają porcję najwyżej na `CZEKA` klatek.
  H.uniewaznij(); let porcji = 0; for (let k = 0; k < 10 * KASKADY.CZEKA; k++) { const z = H.krok({ x: oko.x, y: oko.y - 1300, z: oko.z }, [0, -1, 0], 5000, SLONCE, 1 / 60, false); if (z) { porcji++; if (z.pierwszy) z.rysunkow = 40; if (z.faza === 'wypiek') H.zamknij(); } }
  assert.ok(porcji >= 9 && porcji <= 11, `${porcji} porcji`);
});

test('Kaskady: klatka lotu nie robi obiektów ani tablic (najwyżej parę liczb w polach)', async () => {
  const H = kaskady(), oko = { x: 6.4e6, y: 1.1e6, z: 900 }, przod = [0, -1, 0];
  const klatka = () => { oko.y -= 8; const z = H.krok(oko, przod, 5000, SLONCE, 1 / 60); if (z) { if (z.pierwszy) z.rysunkow = 40; if (z.faza === 'wypiek') H.zamknij(); } };
  for (let k = 0; k < 4000; k++) klatka();
  const naKlatke = await untilSteady(() => allocatedBytes(klatka, 2000) / 2000, (b) => b < 48, { warm: () => { for (let k = 0; k < 2000; k++) klatka(); } });
  assert.ok(naKlatke < 48, `${naKlatke} B na klatkę`);
});

test('Kaskady: przy Słońcu nad horyzontem lot wzdłuż promienia nie wychodzi z zakresu położeń mapy', () => {
  for (const wys of [2, 12, 20]) for (const v of [300, 900]) {
    const a = wys * Math.PI / 180, L = jednostkowy(.8 * Math.cos(a), .6 * Math.cos(a), Math.sin(a)), H = kaskady(); let naj = 0;
    lot(H, { klatek: 3600, v, kier: [.8, .6, 0], slonce: L, odl: 2000, co(h, k, n, oko) {
      if (k < 120) return;
      for (const s of h.stan) if (s.moc > 0) { const O = s.okno.osie, w = (oko.x * O[6] + oko.y * O[7] + oko.z * O[8] - s.okno.w0) / (2 * s.okno.zakres) + .5; naj = Math.max(naj, Math.abs(w - .5)); }
    } });
    assert.ok(naj < .4, `Słońce ${wys} stopni, ${v} m/s: ${(naj + .5).toFixed(2)} zakresu`);
  }
});

test('Kaskady: przepisane bufory przerywają rysunek w toku (także dalekiego poziomu), a gotowych map nie ruszają', () => {
  const H = kaskady(), oko = lot(H, { klatek: 90, v: 0 }), krok = () => { const z = H.krok(oko, [0, -1, 0], 5000, SLONCE, 1 / 60); if (z) { if (z.pierwszy) z.rysunkow = 100; if (z.faza === 'wypiek') H.zamknij(); } return z; };
  H.uniewaznij(3); let z = krok(); while (!(z?.poziom === 3 && z.faza === 'rysunek' && z.od > 0)) z = krok();
  const okna = H.stan.map((s) => s.okno); H.przerwijRysunek();
  z = krok(); assert.ok(z.pierwszy && z.faza === 'rysunek', 'rysunek zaczyna się od nowa'); H.stan.forEach((s, l) => assert.equal(s.okno, okna[l]));
  while (z?.faza !== 'wypiek') z = krok(); H.przerwijRysunek(); const po = krok(); assert.ok(po === null || po.faza === 'wypiek' || po.pierwszy, 'narysowany poziom idzie do końca');
  for (let k = 0; k < 400; k++) z = krok(); assert.equal(z, null); assert.ok(H.stan.every((s) => !s.niewazne));
});

// ── Odczyt na znanej bryle ──
const POSADZKA = 6000, DACH = { z: 1700, pol: 2000 };
/** Posadzka na z = 0 i dach nad nią; osadzenie i punkt początkowy daleko od zera, jak w grze. */
function scenaDachu() {
  const srodek = new T.Vector3(6.4e6, 1.1e6, 0), mat = new T.MeshBasicNodeMaterial();
  const plyta = (pol, z, gr) => { const g = new T.BoxGeometry(2 * pol, 2 * pol, gr).translate(0, 0, z - gr / 2), m = new T.Mesh(g, mat); g.computeBoundingSphere(); m.position.copy(srodek); m.updateMatrixWorld(true); return m; };
  return { srodek, siatki: [plyta(POSADZKA, 0, 200), plyta(DACH.pol, DACH.z, 4)] };
}
/** Prawdziwy WGSL funkcji materiału na liście punktów: `f({ rel, n })` → vec4. */
function naPunktach(f, punkty, lustra) {
  const dane = new Float32Array(8 * punkty.length); punkty.forEach(({ rel, n }, i) => { dane.set(rel, 8 * i); dane.set(n, 8 * i + 4); });
  const b = storage(new T.StorageBufferAttribute(dane, 4), 'vec4', 2 * punkty.length).toReadOnly().setName('probki'), cel = new T.StorageTexture(punkty.length, 1), wyn = []; cel.type = T.FloatType; cel.name = 'wynik';
  const k = Fn(() => { const i = instanceIndex, rel = vec3(0).toVar(), n = vec3(0).toVar(); rel.assign(b.element(i.mul(2)).xyz); n.assign(b.element(i.mul(2).add(1)).xyz); textureStore(cel, uvec2(i, 0), f({ rel, n })); })().compute(punkty.length);
  G.renderer.compute(k); const { kod, O } = srodowisko(G.renderer, k, new Map([[cel, { store: ([x], v) => { wyn[x] = v; } }], ...lustra])), g = tlumacz(kod);
  assert.ok(!kod.includes('textureSampleCompare') && !/\bdpdx|dpdy/.test(kod)); for (let i = 0; i < punkty.length; i++) g(i, O);
  return wyn;
}
const lustroKaskad = (K, warstwy) => [K.tekstura, { load: (x, y, l) => { if (x < 0 || y < 0 || x >= BOK_KASKAD || y >= BOK_KASKAD) throw new Error(`odczyt poza mapą: ${x}, ${y}`); const o = 4 * (y * BOK_KASKAD + x), t = warstwy[l]; return [t[o] / 255, t[o + 1] / 255, t[o + 2] / 255, t[o + 3] / 255]; } }];

test('Kaskady: prawdziwy WGSL na dachu nad posadzką — pod dachem ciemno, obok pełne Słońce, półcień rośnie z wysokością, dach oświetlony', DLUGI, async () => {
  const S = scenaDachu(), K = kaskadySlonca({ nazwa: 'proba' }), L = SLONCE, oko = new T.Vector3(S.srodek.x + 300, S.srodek.y + 5200, 1500), przod = [0, -.94, -.34];
  K.ustawRzucajace(S.siatki.map((siatka) => ({ siatka, pozycja: null }))); K.ustawOko(oko, przod, 5000, L, 6.5e-4); await K.przygotuj(G.renderer);
  const w = kaskadyNaProcesorze(G.renderer, K, { oko, przod, odleglosc: 5000, L }); assert.equal(w.okien, ILE);
  // Punkt posadzki (x, y) względem środka: gdzie na wysokości dachu wychodzi promień ku Słońcu.
  const t = DACH.z / L.z, wzgl = (x, y, z = 0) => [S.srodek.x + x - oko.x, S.srodek.y + y - oko.y, z - oko.z], podl = (x, y) => ({ rel: wzgl(x, y), n: [0, 0, 1] });
  const cienX = -L.x * t, cienY = -L.y * t;                       // środek cienia dachu na posadzce
  const brzeg = DACH.pol + cienY, promien = DACH.z / L.z * Math.tan(KASKADY.ALFA) / L.z;      // krawędź cienia od strony +y i promień półcienia wzdłuż y (przybliżenie)
  const punkty = [podl(cienX, cienY), podl(cienX + 1500, cienY - 1500), podl(cienX, brzeg + 3 * promien), podl(cienX, brzeg - 3 * promien), podl(cienX, brzeg), podl(4500, 3000), { rel: wzgl(0, 0, DACH.z), n: [0, 0, 1] }, { rel: wzgl(0, 0, DACH.z - 4), n: [0, 0, -1] }, { rel: wzgl(0, DACH.pol, DACH.z - 2), n: [0, 1, 0] }];
  const v = naPunktach(({ rel, n }) => { const q = K.widocznosc({ rel, n }); return vec4(q.s, q.waga, q.okolica, q.wagaO); }, punkty, [lustroKaskad(K, w.warstwy)]), s = v.map((q) => q[0]);
  assert.ok(v.every((q, i) => i === 7 || q[1] > .99), 'mapa zna każde miejsce'); assert.ok(s[0] === 0 && s[1] === 0, `pod dachem ${s.slice(0, 2)}`);
  assert.equal(s[2], 1); assert.equal(s[3], 0); assert.ok(s[4] > .2 && s[4] < .8, `na krawędzi ${s[4]}`); assert.equal(s[5], 1); assert.equal(s[6], 1, 'dach sam siebie nie zacienia'); assert.equal(s[7], 0, 'spód dachu'); assert.equal(s[8], 1, 'lico dachu od Słońca');
  assert.ok(v[0][2] < .05 && v[5][2] > .95, `okolica pod dachem ${v[0][2]}, na otwartym ${v[5][2]}`);
  // Średni błąd wobec promieni do tarczy Słońca (dach to prostokąt, więc promień liczy się wprost).
  const los = (() => { let z = 7; return () => { z = Math.imul(z ^ z >>> 15, 1 | z); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; }; })(), O = osieSlonca(L);
  const proby = Array.from({ length: 700 }, () => [los() * 7000 - 3500 + cienX, los() * 7000 - 3500 + cienY]).filter(([x, y]) => Math.max(Math.abs(x), Math.abs(y)) < POSADZKA - 300);
  const wzorzec = proby.map(([x, y]) => { let n = 0; for (let q = 0; q < 64; q++) { const r = Math.sqrt((q + .5) / 64) * KASKADY.ALFA, f = q * 2.399963, d = [0, 1, 2].map((k) => O[6 + k] + O[k] * r * Math.cos(f) + O[3 + k] * r * Math.sin(f)), a = DACH.z / d[2]; if (Math.abs(x + d[0] * a) > DACH.pol || Math.abs(y + d[1] * a) > DACH.pol) n++; } return n / 64; });
  const mapa = naPunktach(({ rel, n }) => { const q = K.widocznosc({ rel, n }); return vec4(q.s, q.waga, 0, 1); }, proby.map(([x, y]) => podl(x, y)), [lustroKaskad(K, w.warstwy)]);
  const blad = mapa.reduce((a, q, i) => a + Math.abs(q[0] - wzorzec[i]), 0) / proby.length; assert.ok(blad < .03, `średni błąd ${blad}`);
  assert.ok(mapa.every((q, i) => Math.abs(q[0] - wzorzec[i]) < .75), 'żadnego odwróconego miejsca');
  K.dispose();
});

// ── Spięcie z ringiem ──
const R = ring(), glb = (n) => { const b = readFileSync(new URL('../assets/' + n + '.glb', import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const naRingu = (luk, bok, z) => { const o = R.orbita, a = o.kat - luk / o.r, c = R.uklad.srodekRingu; return { x: c.x + (o.r + bok) * Math.cos(a), y: c.y + (o.r + bok) * Math.sin(a), z }; };

test('Cienie portu: F2 „dawne” oddaje pełne Słońce i dawny wzór, a brak ringu — pełne Słońce okrętowi', () => {
  const f = (wzor) => naPunktach(wzor, [{ rel: [100, 200, -50], n: [0, 0, 1] }, { rel: [9000, 200, -50], n: [.6, 0, .8] }], teksturyZastepcze());
  for (const [stan, jest] of [['dawne', 1], ['nowe', 0], ['dawne', 0]]) {
    ustawSwiatloZrodel(stan); RING_PORTU.jest.value = jest;
    for (const v of f(({ rel, n }) => { const a = slonceRingu(rel, n), b = cienRinguNaOkret(rel, n); return vec4(a.s, a.okolica, b.s, b.okolica); })) assert.deepEqual(v, [1, 1, 1, 1], `${stan} ${jest}`);
  }
  ustawSwiatloZrodel('nowe'); RING_PORTU.jest.value = 0;
  assert.equal(ZRODLA.nowe.value, 1); assert.ok(sredniaWidocznosc(.755) > .55 && sredniaWidocznosc(.5) < .4);
});
/** Lustra tekstur zastępczych: kaskady 1 × 1 i głębia 1 × 1. */
function teksturyZastepcze() { const w = []; const k = Fn(() => { const a = slonceRingu(vec3(0), vec3(0, 0, 1)); textureStore(wZastepczy, uvec2(0, 0), vec4(a.s)); })().compute(1); G.renderer.compute(k); for (const g of G.renderer._nodes.getForCompute(k).bindings) for (const b of g.bindings) if (b.isSampledTexture) w.push([b.texture, { load: () => [0, 0, 0, 0] }]); return w; }
const wZastepczy = new T.StorageTexture(1, 1); wZastepczy.type = T.FloatType; wZastepczy.name = 'zastępczy wynik';

test('Cienie portu na procesorze: pod dachem bramy G i w tunelu R01 nie ma Słońca, na otwartym jest, półcień jest ciągły', () => {
  const o = R.orbita, s = lukBramy21(o, 0), L = R.slonce(s), cien = cienPortuCpu(R.uklad, L), w = (l, b, z) => { const p = naRingu(l, b, z); return cien(p.x, p.y, p.z); };
  const [od, po] = DACH_BRAMY.hale[1];
  assert.ok(w(s, (od + po) / 2, -300) < .02, 'środek hali'); assert.equal(w(s, 22000, 0), 1); assert.equal(w(s + 40000, 5000, 200), 1); assert.equal(w(s, (od + po) / 2, 2600), 1, 'nad dachem');
  let naj = 0, przed = null; for (let b = 16000; b > 9000; b -= 10) { const v = w(s, b, -300); if (przed !== null) naj = Math.max(naj, Math.abs(v - przed)); przed = v; } assert.ok(naj < .15, `skok ${naj}`);
  const bez = cienPortuCpu(R.uklad, { x: 0, y: 1, z: 0 }), p = naRingu(s, 10000, 0); assert.equal(bez(p.x, p.y, p.z), 1, 'Słońce na horyzoncie');
});

test('Cień dachu tarasu: WGSL zgadza się z procesorem, pod dachem zamkniętej dzielnicy ciemno, na otwartych ulicach pełne Słońce', () => {
  const o = R.orbita, u = R.u, c = R.uklad.srodekRingu; ustawSwiatloZrodel('nowe');
  // środek zamkniętej i otwartej dzielnicy
  const szukaj = (f0) => { for (let s = 0; s < o.obwod; s += 2000) if ([-9000, 0, 9000].every((d) => zgiecie21(u, s + d) === f0)) return s; throw new Error('brak dzielnicy ' + f0); };
  for (const f of [1, 0]) {
    const s = szukaj(f), a = o.kat - s / o.r, oko = naRingu(s, 4000, 3000);
    for (const strona of [1, -1]) {      // Słońce od strony kosmosu i od strony planety
      const L = jednostkowy(strona * .42 * Math.cos(a), strona * .42 * Math.sin(a), .75); SLONCE_TARASU.value.set(L.x, L.y, L.z); ustawPlanOka(oko.x - c.x, oko.y - c.y, oko.z, o, u);
      const miejsca = []; for (let y = -3000; y > -20000; y -= 1300) for (const z of [-400, 900, 2500, 5000, 7600]) if (f || z < 0) miejsca.push([y, z]);
      const w = naPunktach(({ rel }) => vec4(slonceTarasu(rel)), miejsca.map(([y, z]) => { const p = naRingu(s, y, z); return { rel: [p.x - oko.x, p.y - oko.y, p.z - oko.z], n: [0, 0, 1] }; }), []).map((q) => q[0]);
      miejsca.forEach(([y, z], i) => { const cpu = slonceTarasuCpu(y, z - PLAN_TN.poziom, f, { r: strona * .42 / Math.hypot(.42, .75), z: .75 / Math.hypot(.42, .75) }); assert.ok(Math.abs(cpu - w[i]) < .06, `f ${f}, strona ${strona}, y ${y}, z ${z}: karta ${w[i]}, procesor ${cpu}`); });
      if (!f) assert.ok(w.every((v) => v === 1), 'otwarta dzielnica');
      else { const v = (y, z) => slonceTarasuCpu(y, z - PLAN_TN.poziom, 1, { r: strona * .488, z: .87 }); assert.equal(v(-13200, 6500), 0, 'pod dachem'); assert.equal(v(-4000, -400), strona > 0 ? 1 : v(-4000, -400)); assert.ok(strona > 0 || v(-9000, -400) === 0, 'ściana od strony planety'); }
    }
  }
  ustawSwiatloZrodel('dawne'); assert.deepEqual(naPunktach(({ rel }) => vec4(slonceTarasu(rel)), [{ rel: [0, 0, 0], n: [0, 0, 1] }], [])[0], [1, 1, 1, 1]); ustawSwiatloZrodel('nowe');
});

/** Zmienne czytane poza gałęzią, w której dostały wartość (jak w `ring21Materialy.test.mjs`). */
function pozaGalezia(kod) {
  const zle = [], stos = [new Set()], gora = () => stos[stos.length - 1];
  for (const l of kod.slice(kod.indexOf('// flow')).split('\n')) {
    const s = l.trim(); if (!s || /^(var|let) /.test(s)) continue;
    if (s.startsWith('}')) { const b = stos.pop(); if (!stos.length) break; if (s !== '}') { gora().obok = b; stos.push(new Set()); continue; } if (gora().obok) { for (const v of b) if (gora().obok.has(v)) gora().add(v); gora().obok = null; } else if (b.warunek) gora().obok = b; continue; }
    if (!s.startsWith('if')) gora().obok = null;
    const a = s.match(/^(nodeVar\d+)(\.\w+)? = (.*)/); for (const [v] of (a ? a[3] : s).matchAll(/\bnodeVar\d+/g)) if (!stos.some((b) => b.has(v))) zle.push(v);
    if (s.endsWith('{')) { const b = new Set(); b.warunek = s.startsWith('if'); stos.push(b); } else if (a) gora().add(a[1]);
  }
  return zle;
}
const [P, siatkiPortow] = await (async () => {
  const p = await miastoGry(R), porty = await wczytajPortyC(R.uklad.punkty.porty, glb('porty-c'));
  return [p, siatkiPortowC(porty, R.uklad.poczatek, uniform(new T.Vector3(0, 0, 1)), R.uklad.droga.korpus, BARWY_STOCZNI)];
})();
const grupa = new T.Group(); grupa.position.set(R.uklad.poczatek.x, R.uklad.poczatek.y, 0); for (const m of [...P.siatki, ...siatkiPortow]) { m.updateMatrix(); m.matrixAutoUpdate = false; grupa.add(m); } grupa.updateMatrixWorld(true);

test('Materiały ringu: port, bramy, przęsła, kanał, M03 i kadłub czytają kaskady, bez porównującej próbki i bez zmiennych sprzed gałęzi', DLUGI, () => {
  const kody = new Map();
  for (const m of grupa.children) {
    if (kody.has(m.material)) continue; const b = G.renderer.backend.createNodeBuilder(m, G.renderer); b.scene = new T.Scene(); b.camera = new T.PerspectiveCamera(); b.material = m.material; b.context.material = m.material; b.build(); kody.set(m.material, [b.vertexShader, b.fragmentShader]);
  }
  const nazwy = [...kody.keys()].map((m) => m.name), zKaskad = nazwy.filter((n, i) => [...kody.values()][i][1].includes('ringCienA0'));
  assert.deepEqual(zKaskad.sort(), [
    'Terra Nova / brama tranzytowa', 'Terra Nova / frachtowiec i przeładunek M03', 'Terra Nova / przęsła orbitalne',
    'ringStocznia/Terra Nova', 'ringStocznia/porty C',
    'Terra Nova / pokład lewej strony', 'Lewa strona / bryły', 'Lewa strona / bryły, próg', 'Lewa strona / drzewa'
  ].sort());
  for (const [m, kod] of kody) for (const k of kod) {
    assert.ok(!k.includes('textureSampleCompare'), m.name);
    assert.ok(!k.includes('texture_depth_multisampled'), `${m.name}: głębia okrętów wielopróbkowa`);
    assert.deepEqual(pozaGalezia(k), [], m.name);
  }
  // Miasto bierze cień dachu ze wzoru, w każdym materiale, który pyta o Słońce.
  assert.deepEqual([...kody].filter(([, [v, f]]) => (v + f).includes('ring21Oko') && !(v + f).includes('ring21SlonceTarasu')).map(([m]) => m.name), []);
  for (const [m, [v, f]] of kody) if (/TN2|zabudowa odległa|odległe ulice|ogrody i wieżowce/.test(m.name)) assert.ok((v + f).includes('ring21SlonceTarasu'), m.name);
});

test('Cienie portu w grze: rzucający ze sceny, wypiek pod kurtyną, lot bez nowych pipeline’ów i podmiana tekstury w materiałach', async () => {
  const lista = rzucajacyPortu(grupa.children), nazwy = lista.map((r) => r.siatka.name);
  for (const n of ['RingStocznia:R01', 'RingStocznia:R01:kanal', 'RingStocznia:R01:tunel', 'RingStocznia:H02', 'RingStocznia:M03', 'RingStocznia:P04', 'RingStocznia:korpus', 'RingStocznia:21:Skorupa miasta', 'RingStocznia:21:Portal', 'RingStocznia:21:Przelot-LOD', 'RingStocznia:21:Pylon']) assert.ok(nazwy.includes(n), n);
  assert.ok(!nazwy.some((n) => /LED|prom-tn|przeladunek|Taksowka|Piesi|TN2/.test(n)), 'ruch i domy nie rzucają');
  const C = cienPortu21({ uklad: R.uklad }), s = lukBramy21(R.orbita, 0), oko = naRingu(s, 11000, 600), L = R.slonce(s), kadr = () => C.ustawOko(oko, [0, -1, 0], 6000, L, 6.5e-4, true);
  C.ustawRzucajace(lista, P.stan); kadr(); const w = await C.wypiecz(G.renderer); assert.equal(w.okien, ILE); assert.ok(w.rysunkow > 60 && w.trojkatow > 2e6, JSON.stringify(w));
  // 14 s lotu przez bramę wzdłuż kanału: przęsła zmieniają sektor, okna się wymieniają.
  G.potoki.length = 0; G.A.zle.length = 0; const przed = C.kaskady.licz.okien; let luk = s;
  for (let k = 0; k < 840; k++) { luk += 500 / 60; Object.assign(oko, naRingu(luk, 300, 500)); if (k % 60 === 0) { R.uklad.droga.pula.luk = luk; P.pozycja(oko.x, oko.y, oko.z, k / 60, true); grupa.updateMatrixWorld(true); } kadr(); C.krok.update({ renderer: G.renderer, dt: 1 / 60 }); assert.equal(RING_PORTU.jest.value, 1); }
  assert.deepEqual(G.potoki, []); assert.deepEqual(G.A.zle, []); assert.ok(C.kaskady.licz.okien - przed > 6, `${C.kaskady.licz.okien - przed} okien w locie`);
  assert.equal(C.kaskady.U.jest.value, 1);
  // Materiał rozgrzany z teksturą zastępczą czyta po wypieku prawdziwą.
  const m = grupa.children.find((q) => q.name === 'RingStocznia:H02'), scena = new T.Scene(), kam = new T.PerspectiveCamera(); scena.add(m.clone()); scena.children[0].visible = true; scena.children[0].frustumCulled = false; const tekstury = []; const draw = G.renderer.backend.draw;
  G.renderer.backend.draw = function (ro, ...reszta) { for (const g of ro.getBindings()) for (const b of g.bindings) if (b.isSampledTexture) tekstury.push(b.texture); return draw.call(this, ro, ...reszta); }; try { G.renderer.render(scena, kam); } finally { G.renderer.backend.draw = draw; }
  assert.ok(tekstury.includes(C.kaskady.tekstura), 'materiał czyta tablicę kaskad');
  // Daleko od ringu praca stoi, a ring zostaje przy średniej; okręt jest w pełnym Słońcu.
  Object.assign(oko, naRingu(s, 400000, 0)); const okien = C.kaskady.licz.okien; for (let k = 0; k < 30; k++) { kadr(); C.krok.update({ renderer: G.renderer, dt: 1 / 60 }); } assert.equal(C.kaskady.licz.okien, okien); assert.equal(C.kaskady.U.jest.value, 0); assert.equal(RING_PORTU.jest.value, 1);
  // Postój przy ringu: cały krok cieni portu (harmonogram, uniformy, okręty) nie robi obiektów ani tablic. Sam jeden daje 0 B, a po przejściu przez
  // wiele rodzajów obiektów, jak w tym teście i w grze, V8 pakuje w nim siedem do dziewięciu ułamków (113–145 B).
  Object.assign(oko, naRingu(s, 11000, 600)); const ctx = { renderer: G.renderer, dt: 1 / 60 }, klatka = () => { C.ustawOko(oko, KIER, 6000, L, 6.5e-4, true); C.krok.update(ctx); }, KIER = [0, -1, 0];
  for (let k = 0; k < 3000; k++) klatka();
  const naKlatke = await untilSteady(() => allocatedBytes(klatka, 2000) / 2000, (b) => b < 200, { warm: () => { for (let k = 0; k < 2000; k++) klatka(); } }); assert.ok(naKlatke < 200, `${naKlatke} B na klatkę postoju`);
  // Druga lista rzucających nie zabiera siatkom obrazu buforów z karty.
  const zniszczone = []; for (const m of grupa.children) for (const a of Object.values(m.geometry.attributes)) { const b = G.renderer.backend.get(a)?.buffer; if (b?.destroy) { const f = b.destroy; b.destroy = function () { zniszczone.push(m.name); return f.call(this); }; } }
  C.ustawRzucajace(lista, P.stan); C.dispose(); assert.deepEqual(zniszczone, []); assert.equal(RING_PORTU.jest.value, 0);
});

test('Dach hali C i klocki stoczni trafiają do każdej mapy: pod dachem nie ma Słońca, obok jest', DLUGI, async () => {
  const u = R.uklad, mat = new T.MeshBasicNodeMaterial(), partia = (nazwa, dane) => { const m = new T.Mesh(geometria(dane.data, dane.count), mat); m.name = nazwa; m.position.set(u.poczatek.x, u.poczatek.y, 0); m.updateMatrixWorld(true); return m; };
  const siatki = [partia('RingStocznia:bryly', daneInstancji(u.bryly, [], u.poczatek, (b) => b.rola !== 'pole' && !b.dach)), partia('RingStocznia:dach', daneInstancji(u.bryly, [], u.poczatek, (b) => b.dach))];
  const lista = rzucajacyPortu(siatki), K = kaskadySlonca({ nazwa: 'halaC' }), s = R.orbita.hala, oko = naRingu(s + 500, 3000, 2600), L = R.slonce(s), przod = [0, 0, -1];
  assert.ok(lista.every((r) => r.promien > 1000 && r.promien < 20000), lista.map((r) => r.promien).join());
  K.ustawRzucajace(lista); K.ustawOko(oko, przod, 3000, L, 6.5e-4); await K.przygotuj(G.renderer); const w = kaskadyNaProcesorze(G.renderer, K, { oko, przod, odleglosc: 3000, L }); assert.equal(K.licz.rysunkow, 2 * ILE);
  const p = (l, b, z) => { const q = naRingu(s + l, b, z); return { rel: [q.x - oko.x, q.y - oko.y, q.z - oko.z], n: [0, 0, 1] }; };
  const v = naPunktach(({ rel, n }) => { const q = K.widocznosc({ rel, n }); return vec4(q.s, q.waga, 0, 1); }, [p(0, 0, 1500), p(1500, 1500, 1200), p(-2500, -1000, 1500), p(0, 0, 9000), p(0, 24000, 0)], [lustroKaskad(K, w.warstwy)]);
  for (const i of [0, 1, 2]) assert.ok(v[i][0] < .02 && v[i][1] > .99, `pod dachem hali ${i}: ${v[i]}`); for (const i of [3, 4]) assert.ok(v[i][0] > .98, `na otwartym ${i}: ${v[i]}`);
  K.dispose();
});

test('Brama G z prawdziwych trójkątów: pod dachem nie ma Słońca, na pomoście jest, a ten sam materiał w Słońcu jest co najmniej 6 razy jaśniejszy', DLUGI, async () => {
  const s = lukBramy21(R.orbita, 0), oko = naRingu(s, 11200, 560), cel = naRingu(s, 5000, -420), odl = Math.hypot(cel.x - oko.x, cel.y - oko.y, cel.z - oko.z), przod = [(cel.x - oko.x) / odl, (cel.y - oko.y) / odl, (cel.z - oko.z) / odl], L = R.slonce(s), C = cienPortu21({ uklad: R.uklad }), K = C.kaskady;
  R.uklad.droga.pula.luk = s; P.pozycja(oko.x, oko.y, oko.z, 1, true); grupa.updateMatrixWorld(true); C.ustawRzucajace(rzucajacyPortu(grupa.children), P.stan); C.ustawOko(oko, przod, odl, L, 6.5e-4, true); await K.przygotuj(G.renderer);
  const w = kaskadyNaProcesorze(G.renderer, K, { oko, przod, odleglosc: odl, L }); RING_PORTU.jest.value = 1; ustawSwiatloZrodel('nowe');
  const p = (l, b, z) => { const q = naRingu(s + l, b, z); return { rel: [q.x - oko.x, q.y - oko.y, q.z - oko.z], n: [0, 0, 1] }; }, sl = vec3(L.x, L.y, L.z), lustra = [lustroKaskad(K, w.warstwy), ...teksturyZastepcze().filter(([t]) => t !== K.tekstura)];
  const punkty = [p(200, 11000, 300), p(-900, 9500, 200), p(0, 4000, 300), p(0, 20000, 0), p(9000, 15000, 3000)], v = naPunktach(({ rel, n }) => { const q = slonceRingu(rel, n), E = swiatloPortu(n, sl, .86, float(.85), false, { punkt: { P: rel, V: vec3(1), s: q.s, okolica: q.okolica } }); return vec4(q.s, q.okolica, E.y, 1); }, punkty, lustra);
  // Szczelina 285 m między dachami hal Portal i Przelot nie kładzie na posadzce cienkiego paska (plama z otwartego boku hali leży przy l < −500).
  const styk = []; for (let b = 8900; b <= 11200; b += 20) for (const l of [-300, 100, 700, 1300, 1700]) styk.push(p(l, b, -380));
  const jasne = naPunktach(({ rel, n }) => vec4(slonceRingu(rel, n).s), styk, lustra).filter((q) => q[0] > .05).length; assert.equal(jasne, 0, `${jasne} jasnych miejsc z ${styk.length}`);
  for (const i of [0, 1, 2]) assert.ok(v[i][0] < .05, `pod dachem ${i}: ${v[i]}`); for (const i of [3, 4]) assert.ok(v[i][0] > .95, `na otwartym ${i}: ${v[i]}`);
  assert.ok(v[3][2] > 6 * Math.max(v[0][2], v[1][2], v[2][2]), `natężenia ${v.map((q) => q[2].toFixed(3))}`);
  C.dispose();
});
