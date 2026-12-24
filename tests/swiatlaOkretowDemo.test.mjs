// Podgląd świateł okrętów (`dema/swiatla-okretow.html`): opis scen, kamera ujęć zgodna z kamerą gry, miejsca przy Ziemi (cień,
// Słońce, powietrze), materiały ringu i dymu w WGSL oraz flota z wrakiem (test długi, czyta modele z dysku).
// node --test tests/swiatlaOkretowDemo.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { DLUGI } from './helpers/dlugie.mjs';
import * as S from '../dema/swiatla-okretow/sceny.js';
import { utworzKamere, krokKamery, rzutNaEkran } from '../src/gra/kamera.js';
import { zbudujUklad } from '../src/gra/mapaUkladu.js';
import { kuleSwiata } from '../src/gra/cialaNiebieskie.js';
import { daneCialZKul } from '../src/gra/swiatlo/modul.js';
import { luminancjaCpu, widocznoscSloncaCpu } from '../src/3d/slonce/cienCial.js';
import { NAV_LIGHT_DEFAULT_STYLE, NAV_LIGHT_STYLES, navBlinkCode, navBlinkValue, navPhaseFromId } from '../src/data/shipNavLights.js';

const WYMAGANE = ['SAM', 'SLONCE', 'PRZECHYL', 'ZASLONA', 'W-SNOPIE', 'PATRZY-W-LAMPE', 'RING', 'BITWA', 'DALEKO', 'GASNIE', 'ATMOSFERA'];
const DEG = Math.PI / 180, W = 2560, H = 1440;
const roz = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const nrm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const il = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Kąt [°] między osią dziobu gracza a kierunkiem od jego dziobu do punktu. */
function katOdOsi(pozy, punkt) {
  const R = S.macierzPozy(pozy.gracz), L = S.zRamy(pozy.gracz, [S.DZIOB_GRACZA, 0, 0]);
  return Math.acos(il([R[0], R[3], R[6]], nrm([punkt[0] - L[0], punkt[1] - L[1], punkt[2] - L[2]]))) / DEG;
}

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
  for (const uj of ['przod', 'bok', 'wstecz']) { const [P, o] = oko('W-SNOPIE', uj); assert.ok(katOdOsi(P, o) < 4, `W-SNOPIE/${uj}`); }
  for (const [uj, lo, hi] of [['wprost', 0, 3], ['12-stopni', 10, 14], ['35-stopni', 32, 38]]) { const [P, o] = oko('PATRZY-W-LAMPE', uj), k = katOdOsi(P, o); assert.ok(k >= lo && k <= hi, `PATRZY-W-LAMPE/${uj}: ${k}`); }
  const z = S.pozySceny(S.SCENY.ZASLONA, t);
  assert.ok(katOdOsi(z, [z.m07.x, z.m07.y, z.m07.z]) < 6, 'niszczyciel w świetle w chwili zrzutu');
  assert.ok(katOdOsi(z, [S.MIEJSCE_WRAKU.x, S.MIEJSCE_WRAKU.y, S.MIEJSCE_WRAKU.z]) < 9, 'wrak w świetle');
  const boki = [0, 4, 8, 12, 16, 20, 24].map((s) => S.pozySceny(S.SCENY.ZASLONA, s).m07.y);
  assert.ok(Math.max(...boki) - Math.min(...boki) > 400, 'niszczyciel przechodzi przez światło');
  const pr = S.pozySceny(S.SCENY.PRZECHYL, t);
  assert.ok(katOdOsi(pr, [pr.m07.x, pr.m07.y, pr.m07.z]) < 8, 'przed pochylonym dziobem stoi okręt');
  assert.ok(pr.gracz.z > 500);
  const r = S.pozySceny(S.SCENY.RING, t);
  assert.ok(katOdOsi(r, [r.custos.x, r.custos.y, r.custos.z]) < 12, 'mały okręt przed ścianą');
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
