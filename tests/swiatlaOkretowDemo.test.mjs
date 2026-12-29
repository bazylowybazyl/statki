// Podgląd świateł okrętów (`dema/swiatla-okretow.html`): opis scen, kamera ujęć zgodna z kamerą gry, miejsca przy Ziemi (cień,
// Słońce, powietrze), materiały ringu i dymu w WGSL oraz flota z wrakiem (test długi, czyta modele z dysku).
// node --test tests/swiatlaOkretowDemo.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { DLUGI } from './helpers/dlugie.mjs';
import * as S from '../dema/swiatla-okretow/sceny.js';
import { LIMIT_KLATEK, petlaKlatek } from '../dema/swiatla-okretow/takt.js';
import { utworzKamere, krokKamery, rzutNaEkran } from '../src/gra/kamera.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { kuleSwiata } from '../src/gra/cialaNiebieskie.js';
import { daneCialZKul } from '../src/gra/swiatlo/modul.js';
import { luminancjaCpu, widocznoscSloncaCpu } from '../src/3d/slonce/cienCial.js';
import { EARTH_BITE } from '../src/data/earthBite.js';
import { earthBiteFrame } from '../src/3d/earthBiteShape.js';
import { EARTH_SPIN, earthSpinAxis, earthSpinBase, earthSpinQuaternion } from '../src/3d/earthSpin.js';
import { NAV_LIGHT_DEFAULT_STYLE, NAV_LIGHT_STYLES, navBlinkCode, navBlinkValue, navPhaseFromId } from '../src/data/shipNavLights.js';

const WYMAGANE = ['SAM', 'SLONCE', 'PRZECHYL', 'ZASLONA', 'W-SNOPIE', 'PATRZY-W-LAMPE', 'RING', 'BITWA', 'DALEKO', 'GASNIE', 'ATMOSFERA'];
const DEG = Math.PI / 180, W = 2560, H = 1440;
const roz = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const nrm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Kąt [°] między osią świecenia gracza a kierunkiem do punktu: z reflektora `bok` (−1 prawy, 1 lewy, 0 środek dziobu). */
function katOdOsi(pozy, punkt, bok = 0) {
  const R = S.macierzPozy(pozy.gracz), L = S.zRamy(pozy.gracz, [S.DZIOB_GRACZA, bok * S.BOK_REFLEKTORA, 0]);
  return Math.acos(il([R[0], R[3], R[6]], nrm([punkt[0] - L[0], punkt[1] - L[1], punkt[2] - L[2]]))) / DEG;
}
/** Połowa kąta reflektora, przy której sceny muszą działać [°]: stary świeci na 8°, nowy ma mieć ciaśniejszy środek. */
const POL_SNOPU = 7;

test('sceny: komplet z zamówienia, okręty z listy floty, w bitwie i z daleka trzynaście', () => {
  assert.deepEqual(Object.keys(S.SCENY), WYMAGANE);
  assert.equal(S.FLOTA.length, 14); assert.equal(S.FLOTA[0].id, 'gracz'); assert.equal(S.FLOTA.at(-1).wrak, true);
  const ids = new Set(S.FLOTA.map((o) => o.id));
  for (const [id, sc] of Object.entries(S.SCENY)) {
    assert.ok(sc.nazwa && sc.opis && S.MIEJSCA[sc.miejsce], id);
    assert.ok(sc.okrety.gracz, `${id}: bez gracza`);
    for (const k of Object.keys(sc.okrety)) assert.ok(ids.has(k), `${id}: ${k}`);
    assert.equal(new Set(sc.ujecia.map((u) => u.id)).size, sc.ujecia.length, `${id}: nazwy ujęć`);
  }
  assert.equal(Object.keys(S.SCENY.BITWA.okrety).length, 13);
  assert.equal(Object.keys(S.SCENY.DALEKO.okrety).length, 13);
  // teksty panelu bez kodu i skrótów
  for (const sc of Object.values(S.SCENY)) assert.doesNotMatch(`${sc.nazwa} ${sc.opis}`, /[_{}]|[a-z][A-Z]/);
});

test('poza okrętu: baza prostokątna, pochylenie podnosi dziób, przechył lewą burtę', () => {
  for (const P of [{ kurs: 30, pochyl: 25, przechyl: 40 }, { kurs: -118, pochyl: -14, przechyl: 32 }]) {
    const R = S.macierzPozy(P), k = [0, 1, 2].map((c) => [R[c], R[3 + c], R[6 + c]]);
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) assert.ok(Math.abs(il(k[a], k[b]) - (a === b ? 1 : 0)) < 1e-12);
    assert.ok(Math.abs(k[0][2] - Math.sin(P.pochyl * DEG)) < 1e-12);
    assert.equal(Math.sign(k[1][2]), Math.sign(P.przechyl));
    const c = [k[0][1] * k[1][2] - k[0][2] * k[1][1], k[0][2] * k[1][0] - k[0][0] * k[1][2], k[0][0] * k[1][1] - k[0][1] * k[1][0]];
    assert.ok(roz(c, k[2]) < 1e-12, 'prawoskrętna');
  }
  const q = S.zRamy({ x: 5, y: 6, z: 7, kurs: 90, pochyl: 0, przechyl: 0 }, [10, 2, 3]);
  assert.ok(roz(q, [3, 16, 10]) < 1e-12, 'dziób na północ, lewa burta na zachód');
});

test('ujęcia: kamera gry staje w podanym oku i patrzy w cel', () => {
  const u = { X: 6.3e6, Y: -7e6 };
  for (const [id, sc] of Object.entries(S.SCENY)) for (const U of sc.ujecia) {
    const pozy = S.pozySceny(sc, S.CHWILA_ZRZUTU), K = S.kameraUjecia(U, pozy, H), kam = utworzKamere(W, H);
    assert.ok(Number.isFinite(K.zoom) && K.zoom > 0, `${id}/${U.id}`);
    kam.tryb = K.wolna ? 'wolna' : 'zablokowana'; kam.zoom = kam.zoomCel = K.zoom; kam.az = kam.azCel = K.az; kam.kat = kam.katCel = K.kat;
    const c = krokKamery(kam, { dt: 0, u, poza: K.srodek, v: [0, 0] });
    const oko = [c.position.x - u.X, c.position.y - u.Y, c.position.z];
    assert.ok(roz(oko, S.okoKamery(K, H)) < 0.01, `${id}/${U.id}: oko`);
    if (U.oko && !U.wUkladzie) assert.ok(roz(oko, U.oko) < 0.05, `${id}/${U.id}: podane oko`);
    const e = rzutNaEkran(c, u.X + K.srodek[0], u.Y + K.srodek[1], K.srodek[2]);
    assert.ok(Math.abs(e.x - W / 2) < 0.5 && Math.abs(e.y - H / 2) < 0.5, `${id}/${U.id}: cel w środku kadru`);
  }
  // 20 km to odległość oka, nie szerokość kadru
  const D = S.SCENY.DALEKO, K = S.kameraUjecia(D.ujecia[0], S.pozySceny(D, 0), H);
  assert.ok(Math.abs(roz(S.okoKamery(K, H), K.srodek) - 20000) < 1);
});

test('sceny pokazują to, co obiecują: oko w snopie, światło w kamerę, okręt na drodze światła, ściana przed dziobem', () => {
  const t = S.CHWILA_ZRZUTU, oko = (id, uj) => { const sc = S.SCENY[id], P = S.pozySceny(sc, t); return [P, S.okoKamery(S.kameraUjecia(sc.ujecia.find((u) => u.id === uj), P, H), H)]; };
  for (const uj of ['przod', 'bok', 'wstecz']) { const [P, o] = oko('W-SNOPIE', uj); assert.ok(katOdOsi(P, o, 1) < 5, `W-SNOPIE/${uj}: oko w lewym snopie`); }
  {
    const [P, o] = oko('W-SNOPIE', 'bok'), c = [P.custos.x, P.custos.y, P.custos.z], K = S.kameraUjecia(S.SCENY['W-SNOPIE'].ujecia.find((u) => u.id === 'bok'), P, H);
    assert.ok(katOdOsi(P, c, -1) < 3 && katOdOsi(P, c, 1) > POL_SNOPU, 'mały okręt w drugim snopie, nie w tym z kamerą');
    assert.ok(il(nrm([c[0] - o[0], c[1] - o[1], c[2] - o[2]]), nrm([K.srodek[0] - o[0], K.srodek[1] - o[1], K.srodek[2] - o[2]])) > Math.cos(25 * DEG), 'i w kadrze');
  }
  for (const [uj, lo, hi] of [['wprost', 0, 3], ['12-stopni', 10, 14], ['35-stopni', 32, 38]]) { const [P, o] = oko('PATRZY-W-LAMPE', uj), k = katOdOsi(P, o); assert.ok(k >= lo && k <= hi, `PATRZY-W-LAMPE/${uj}: ${k}`); }
  const z = S.pozySceny(S.SCENY.ZASLONA, t);
  // pancernik (744 j., dziób 436 j. przed środkiem masy) zasłania część snopa: rufa i śródokręcie w świetle, za dziobem jasno
  const W1 = [S.MIEJSCE_WRAKU.x, S.MIEJSCE_WRAKU.y, S.MIEJSCE_WRAKU.z], dziob = S.zRamy(z.pancernik, [436, 0, 0]), srodek = [z.pancernik.x, z.pancernik.y, z.pancernik.z];
  assert.ok(katOdOsi(z, srodek, -1) < POL_SNOPU && katOdOsi(z, dziob, 1) < POL_SNOPU, 'pancernik w obu snopach w chwili zrzutu');
  assert.ok(katOdOsi(z, W1, 1) < POL_SNOPU, 'wrak w świetle lewego reflektora');
  const L = S.zRamy(z.gracz, [S.DZIOB_GRACZA, S.BOK_REFLEKTORA, 0]), u = (dziob[0] - L[0]) / (W1[0] - L[0]);
  assert.ok(L[1] + (W1[1] - L[1]) * u > dziob[1] + 40, 'promień do wraku mija dziób pancernika');
  const boki = [0, 4, 8, 12, 16, 20, 24].map((s) => S.pozySceny(S.SCENY.ZASLONA, s).pancernik.y);
  assert.ok(Math.max(...boki) - Math.min(...boki) > 400, 'pancernik przechodzi przez światło');
  const pr = S.pozySceny(S.SCENY.PRZECHYL, t);
  assert.ok(katOdOsi(pr, [pr.pancernik.x, pr.pancernik.y, pr.pancernik.z]) < 4, 'przed pochylonym dziobem stoi okręt');
  assert.ok(pr.gracz.z > 500);
  const r = S.pozySceny(S.SCENY.RING, t);
  assert.ok(katOdOsi(r, [r.custos.x, r.custos.y, r.custos.z], 1) < 3, 'mały okręt przed ścianą w lewym snopie');
  assert.equal(S.SCENY.RING.ujecia.find((x) => x.id === 'posadzka').szukacz[2], -440, 'reflektor za myszą świeci na wierzch posadzki');
  const a = S.pozySceny(S.SCENY.ATMOSFERA, t);
  assert.ok(katOdOsi(a, [a.hasta.x, a.hasta.y, a.hasta.z]) < POL_SNOPU, 'okręt w świetle nad Ziemią');
});

test('miejsca przy Ziemi: cień i powietrze bez Słońca, scena w Słońcu w pełnym świetle', () => {
  const m = zbudujUklad(), planets = m.planets.filter((p) => p.id === 'earth'), kule = kuleSwiata({ ...m, planets }), Z = kule.find((k) => k.id === 'earth');
  assert.equal(Z.R, S.ZIEMIA_R);
  const ziemia = { x: Z.x, y: -Z.y }, slonce = { x: m.SUN.x, y: -m.SUN.y }, D = daneCialZKul(kule, planets);
  const stan = { slonce: { ...slonce, z: 0, R: m.SUN.r }, ciala: D.map((d) => ({ x: d.x, y: d.y, z: 0, R: d.R, atm: d.atm, tint: d.tint, zasieg: d.zasieg })), n: D.length };
  const lum = (id, dx = 0, dy = 0, dz = 0) => { const [x, y] = S.poczatekMiejsca(id, ziemia, slonce); return luminancjaCpu(widocznoscSloncaCpu(x + dx, y + dy, dz, stan)); };
  for (const [dx, dy, dz] of [[0, 0, 0], [4500, 0, 900], [0, -9000, 0], [-4000, 3000, 0], [3500, -9500, 300]]) assert.ok(lum('cien', dx, dy, dz) < 0.002, `cień ${dx}, ${dy}`);
  for (const [dx, dy] of [[0, 0], [4500, 2000], [-1500, -1500]]) assert.ok(lum('slonce', dx, dy) > 0.999, `Słońce ${dx}, ${dy}`);
  for (const [dx, dy] of [[0, 0], [3500, 1200]]) assert.ok(lum('powietrze', dx, dy) < 0.002, 'nocna strona');
  const [x, y] = S.poczatekMiejsca('powietrze', ziemia, slonce), h = Math.hypot(x - ziemia.x, y - ziemia.y) - Z.R;
  assert.ok(h > 800 && h < Z.atm, `w powłoce powietrza: ${h}`);
  // światło schodzi w gęstsze powietrze, ale nie w grunt
  const g = S.SCENY.ATMOSFERA.okrety.gracz, wys = (d) => Math.hypot(x + Math.cos(g.kurs * DEG) * d - ziemia.x, y + Math.sin(g.kurs * DEG) * d - ziemia.y) - Z.R;
  assert.ok(wys(4000) < h - 300 && wys(5000) > 400, `wysokość na końcu światła: ${wys(4000)}`);
});

test('wielki gryz Ziemi po drugiej stronie kuli w każdym miejscu i przez całą najdłuższą scenę', () => {
  const m = zbudujUklad(), e = m.planets.find((p) => p.id === 'earth'), ziemia = { x: e.x, y: -e.y }, slonce = { x: m.SUN.x, y: -m.SUN.y };
  const os = earthSpinAxis(), baza = earthSpinBase(), q = new THREE.Quaternion(), v = new THREE.Vector3(), { C } = earthBiteFrame(EARTH_BITE);
  // brzeg gryzu z zapasem: kąt cięciwy 1,15 promienia gryzu
  const gryz = 2 * Math.asin(1.15 * EARTH_BITE.radiusR / 2) / DEG;
  for (const id of Object.keys(S.MIEJSCA)) for (const t of [0, S.CHWILA_ZRZUTU, S.PRZEBIEG_GASNIE.petla]) {
    v.set(C[0], C[1], C[2]).normalize().applyQuaternion(earthSpinQuaternion(S.DOBA_ZIEMI + EARTH_SPIN.rate * t, os, baza, q));
    const [x, y] = S.poczatekMiejsca(id, ziemia, slonce), d = nrm([x - ziemia.x, y - ziemia.y, 0]), kat = Math.acos(il(d, [v.x, v.y, v.z])) / DEG;
    const horyzont = Math.acos(S.ZIEMIA_R / Math.max(S.ZIEMIA_R + 1, S.MIEJSCA[id].odl)) / DEG;
    assert.ok(kat - gryz > horyzont + 5, `${id}, t = ${t}: gryz ${kat.toFixed(0)}° od miejsca, horyzont ${horyzont.toFixed(0)}°`);
  }
});

test('takt: 60 klatek na sekundę na ekranie 240 Hz i w Chrome narzędzia bez taktu, narzędzie zdejmuje limit tylko na pomiar', () => {
  // zegar wirtualny: rAF przychodzi co `okres`, klatka zajmuje `koszt` [ms]
  const przebieg = (okres, koszt, fps) => {
    let t = 0, klatek = 0, wywolan = 0;
    const kolejka = [];
    const stan = { fps };
    petlaKlatek({ limit: () => stan.fps, teraz: () => t, rysuj: () => { klatek++; t += koszt; return true; },
      rAF: (f) => { let k = Math.floor(t / okres); while (k * okres <= t) k++; kolejka.push([k * okres, f, true]); }, budzik: (f, ms) => kolejka.push([t + ms, f, false]) });
    const doCzasu = (T) => { while (t < T) { const [kiedy, f, raf] = kolejka.shift(); t = Math.max(t, kiedy); if (raf) wywolan++; f(raf ? kiedy : undefined); } };
    doCzasu(1000);     // rozbieg: okres rAF poznany
    klatek = wywolan = 0; doCzasu(5000);
    const pierwsze = { klatek: klatek / 4, wywolan: wywolan / 4 };
    stan.fps = 0; klatek = 0; doCzasu(6000); const bez = klatek;
    stan.fps = LIMIT_KLATEK; doCzasu(6200); klatek = 0; doCzasu(8200);
    return { ...pierwsze, bez, znowu: klatek / 2 };
  };
  for (const [okres, koszt] of [[1000 / 240, 2], [1000 / 60, 3], [0.25, 2], [0.25, 6]]) {
    const p = przebieg(okres, koszt, LIMIT_KLATEK), opis = `okres ${okres.toFixed(2)} ms: ${JSON.stringify(p)}`;
    assert.ok(p.klatek > 57 && p.klatek < 61.5, opis); assert.ok(p.znowu > 57 && p.znowu < 61.5, opis);
    if (okres < 1) { assert.ok(p.wywolan < 600, `puste wywołania, ${opis}`); assert.ok(p.bez > 120, `pomiar bez limitu, ${opis}`); }
  }
  const strona = readFileSync(new URL('../dema/swiatla-okretow/scena.js', import.meta.url), 'utf8'), narzedzie = readFileSync(new URL('../scripts/webgpu/swiatla-okretow-demo.mjs', import.meta.url), 'utf8');
  assert.equal(LIMIT_KLATEK, 60); assert.match(strona, /limit: LIMIT_KLATEK/); assert.match(strona, /petlaKlatek\(\{ limit: \(\) => hak\.limit/); assert.doesNotMatch(strona, /requestAnimationFrame\(klatka/);
  // dwa miejsca pomiaru: koszt sceny i koszt części (`--czesci`); każde oddaje limit po sobie
  assert.equal(narzedzie.split('.limit = 0').length, 3); assert.equal(narzedzie.split('.limit = 60').length, 3);
  assert.ok(narzedzie.indexOf('.limit = 0`') < narzedzie.indexOf('probki(t); (t'), 'limit schodzi tuż przed rundami');
});

test('chwila zrzutu: lampy nawigacyjne gracza błyskają, a przebieg gaszenia ma klatki przed i po każdym zdarzeniu', () => {
  const kod = navBlinkCode(NAV_LIGHT_STYLES[NAV_LIGHT_DEFAULT_STYLE].pattern, navPhaseFromId(1));
  assert.ok(navBlinkValue(S.CHWILA_ZRZUTU, kod) > 0.95);
  const G = S.PRZEBIEG_GASNIE;
  for (let i = 1; i < G.klatki.length; i++) assert.ok(G.klatki[i] > G.klatki[i - 1]);
  for (const z of G.zdarzenia) assert.ok(G.klatki.some((t) => t > z.t && t < z.t + 2), `${z.co}: klatka po zdarzeniu`);
  assert.ok(G.petla > G.klatki.at(-1));
});

test('ring i dym: WGSL buduje się, ring czyta siatkę świateł, dym tylko z modelViewMatrix', async () => {
  const O = await import('../dema/swiatla-okretow/otoczenie.js');
  const { GridLighting, LightGrid } = await import('../src/3d/fx/lightGrid.js');
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const r = new THREE.WebGPURenderer({ canvas }); r.hasFeature = () => false; r.highPrecision = true;
  r.lighting = new GridLighting(new LightGrid({ name: 'fxGrid' }), { mode: 'optIn' });
  const buduj = (mesh) => {
    const b = r.backend.createNodeBuilder(mesh, r); b.material = mesh.material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = mesh.material;
    b.lightsNode = r.lighting.getNode(b.scene); b.lightsNode.setLights([new THREE.DirectionalLight()]); b.build();
    return { vs: b.vertexShader, fs: b.fragmentShader };
  };
  const g = O.geometriaPudel(), stal = buduj(new THREE.Mesh(g, O.materialRingu()));
  assert.match(stal.fs, /fxGridLights/, 'stal ringu bierze światło z siatki');
  const D = new O.Dymy(new THREE.Group()), dym = buduj(D.siatka);
  assert.doesNotMatch(dym.vs, /cameraViewMatrix/);
  D.ustaw(S.SCENY.BITWA.osrodek.kule);
  assert.equal(D.siatka.geometry.instanceCount, 4); assert.equal(D.siatka.visible, true);
  D.ustaw([]); assert.equal(D.siatka.visible, false);
  // ściany pudeł patrzą na zewnątrz
  const P = g.attributes.position, N = g.attributes.normal, I = g.index.array, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < I.length; i += 3) {
    a.fromBufferAttribute(P, I[i]); b.fromBufferAttribute(P, I[i + 1]); c.fromBufferAttribute(P, I[i + 2]); n.fromBufferAttribute(N, I[i]);
    assert.ok(b.sub(a).cross(c.sub(a)).dot(n) > 0, `trójkąt ${i / 3}`);
  }
});

test('flota: wrak z lecącymi płytami, reszta cała, pozy zgodne z opisem, dziób gracza urywa się raz', DLUGI, async () => {
  const { Flota, ustawPoze, wczytajModele } = await import('../dema/swiatla-okretow/okrety.js');
  const root = new URL('..', import.meta.url);
  const modele = await wczytajModele(async (url, typ) => { const b = readFileSync(new URL(`.${url}`, root)); return typ === 'json' ? JSON.parse(b) : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); });
  const F = new Flota(modele), g = F.poId.gracz;
  assert.equal(F.fiz.okrety.length, 14);
  for (const o of S.FLOTA) assert.equal(F.poId[o.id].d.klucz, o.model);
  assert.ok(F.poId.wrak.zniszczony && F.poId.wrak.stan.wolne.length > 100);
  for (const o of S.FLOTA.slice(0, -1)) assert.ok(!F.poId[o.id].zniszczony && F.poId[o.id].stan.wolne.length === 0, o.id);
  const w = F.poId.wrak.model.bodies[0].pos;
  assert.ok(roz([w.x, w.y, w.z], [S.MIEJSCE_WRAKU.x, S.MIEJSCE_WRAKU.y, S.MIEJSCE_WRAKU.z]) < 150, 'wrak został na swoim miejscu');
  const P = S.SCENY.PRZECHYL.okrety.gracz, R = S.macierzPozy(P);
  ustawPoze(g, P);
  assert.ok(roz(g.model.ramaM.o, [P.x, P.y, P.z]) < 1e-6);
  for (let i = 0; i < 9; i++) assert.ok(Math.abs(g.model.ramaM.R[i] - R[i]) < 1e-6, `macierz ${i}`);
  assert.ok(Math.abs(g.d.obrys.x1 - S.DZIOB_GRACZA) < 6);
  assert.ok(F.zdarzenie('trafienie'), 'strzał trafia w kadłub');
  assert.ok(F.zdarzenie('urwij') && g.stan.wolne.length >= 8, 'płyty dziobu odleciały');
  assert.equal(F.uszkodzony, true);
  F.odNowa();
  assert.equal(F.poId.gracz.stan.wolne.length, 0); assert.equal(F.uszkodzony, false);
});
