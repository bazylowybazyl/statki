// Bronie w demie lotu Bellatorem nad miastem: rejestr broni w ręku (`dema/miasto-lot/bronWReku.js`), trafienia wg broni
// (`wybuchyTrafien.js` — style Tempest / Yamato / Helios), kratery w gruncie (`krateryGruntu.js` — profil, pierścienie,
// tylko na lądzie, WGSL z głębią misy), strzelanie grupami (`strzelanie.js` — spust tylko grupy w ręku, parametry broni
// w trafieniu, krater Yamato w gruncie, wiązka Heliosa trafia od razu). Bez GPU (WGSL z NodeBuildera w Node).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { utworzBronWReku, cyfraKlawisza } from '../dema/miasto-lot/bronWReku.js';
import { utworzWybuchy, TRAFIENIA } from '../dema/miasto-lot/wybuchyTrafien.js';
import { utworzKratery, profilKrateru, spadekKrateru, KRATERY } from '../dema/miasto-lot/krateryGruntu.js';
import { utworzStrzelanie, BRON_STRZALU, GRUPY_STRZALU, liniaPrzezKadlub, mapaKadluba } from '../dema/miasto-lot/strzelanie.js';
import { GNIAZDA_BELLATORA } from '../dema/miasto-lot/gniazda.js';
import { parseShipGlb, buildHeightMap } from '../src/3d/ships3d/ships/shipGlb.js';
import { readFileSync } from 'node:fs';

/** Siatka Bellatora z pliku gry (LOD0 — jak `geometriaKadluba` strony, albo pełna). */
const siatkaBellatora = async (pelny = false) => {
  const b = readFileSync(new URL(`../assets/ships3d/pancernik-tn${pelny ? '_pelny' : ''}.glb`, import.meta.url));
  return parseShipGlb(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};

const kamera = () => {
  const kam = new THREE.OrthographicCamera(-500, 500, 300, -300, 1, 20000);
  kam.position.set(0, -6000, 7000);
  kam.lookAt(0, 0, 0);
  kam.updateMatrixWorld();
  return kam;
};

test('broń w ręku: cyfry (Digit, Numpad), domyślna, zajęta cyfra, spust tylko w ręku, klik raz, kazdaKlatka po grupach', () => {
  assert.equal(cyfraKlawisza('Digit3'), 3);
  assert.equal(cyfraKlawisza('Numpad6'), 6);
  assert.equal(cyfraKlawisza('Digit0'), 0);
  assert.equal(cyfraKlawisza('KeyW'), 0);
  const b = utworzBronWReku({ domyslna: 'tempest' });
  const log = [];
  const grupa = (id, cyfra) => ({ id, cyfra, nazwa: id, klatka: (k) => log.push(`${id}:${k.wReku ? 'R' : '-'}${k.ogien ? 'O' : ''}${k.klik ? 'K' : ''}`) });
  b.dodaj(grupa('rakiety', 3));
  assert.equal(b.wybrana, 'rakiety', 'pierwsza grupa w ręku');
  b.dodaj(grupa('tempest', 1));
  assert.equal(b.wybrana, 'tempest', 'domyślna przejmuje rękę, póki gracz nic nie wybrał');
  b.dodaj(grupa('yamato', 2));
  assert.throws(() => b.dodaj(grupa('inna', 2)), /zajęta/);
  assert.throws(() => b.dodaj({ id: 'x', cyfra: 0 }), /1–9/);
  b.kazdaKlatka(() => log.push('sym'));
  // kolejność: po cyfrach, potem wspólna symulacja; spust z klikiem tylko dla grupy w ręku, klik raz
  b.spust(true);
  b.klatka({ dt: 1 / 60 });
  assert.deepEqual(log.splice(0), ['tempest:ROK', 'yamato:-', 'rakiety:-', 'sym']);
  b.klatka({ dt: 1 / 60 });
  assert.deepEqual(log.splice(0), ['tempest:RO', 'yamato:-', 'rakiety:-', 'sym']);
  assert.equal(b.klawisz('Digit2'), true);
  assert.equal(b.klawisz('Digit9'), false, 'cyfra bez grupy');
  b.klatka({ dt: 1 / 60 });
  assert.deepEqual(log.splice(0), ['tempest:-', 'yamato:RO', 'rakiety:-', 'sym']);
  b.spust(false);
  b.klatka({ dt: 1 / 60 });
  assert.deepEqual(log.splice(0), ['tempest:-', 'yamato:R', 'rakiety:-', 'sym']);
  // ponowne dodanie domyślnej po wyborze gracza nie zabiera ręki
  b.dodaj(grupa('tempest', 1));
  assert.equal(b.wybrana, 'yamato');
  assert.deepEqual(b.lista().map((g) => [g.cyfra, g.id, g.wReku]), [[1, 'tempest', false], [2, 'yamato', true], [3, 'rakiety', false]]);
  // rozgrzewka i odbudowa: jedno przywrócenie, wszystkie moduły
  let stan = 0;
  b.dodajRozgrzewke(() => { stan++; return () => { stan--; }; });
  b.dodajRozgrzewke(() => { stan += 10; return () => { stan -= 10; }; });
  const przywroc = b.rozgrzewka();
  assert.equal(stan, 11);
  przywroc();
  assert.equal(stan, 0);
  let odb = 0;
  b.naOdbudowe(() => odb++);
  b.odbuduj();
  assert.equal(odb, 1);
  assert.equal(b.usun('yamato'), true);
  assert.equal(b.wybrana, 'tempest', 'usunięta grupa w ręku — ręka do pierwszej');
});

/** Rodzaje cząstek żywych po jednej klatce (kłęby i smugi) — z danych instancji. */
function rodzaje(wyb, kam) {
  wyb.klatka(1 / 120, kam);
  const [kK, kS] = wyb.siatki;
  const out = { kule: new Set(), smugi: new Set(), palety: new Set() };
  const dK = kK.geometry.getAttribute('iWyA').data.array;
  for (let q = 0; q < kK.geometry.instanceCount; q++) out.kule.add(dK[12 * q + 5]);
  const dS = kS.geometry.getAttribute('iWsA').data.array;
  for (let q = 0; q < kS.geometry.instanceCount; q++) { out.smugi.add(dS[12 * q + 9]); out.palety.add(dS[12 * q + 11]); }
  for (const m of [kK, kS]) {
    const d = m.geometry.getAttribute(m === kK ? 'iWyA' : 'iWsA').data.array;
    for (let i = 0; i < 12 * m.geometry.instanceCount; i++) assert.ok(Number.isFinite(d[i]), `${m.name}: ${i}`);
  }
  return out;
}

test('trafienia wg broni: Tempest — łuki i jony bez ognia, Yamato — fala, plazma, ogień, dym, żar i pożar, Helios — żar i krople metalu', () => {
  const kam = kamera();
  const nowe = () => utworzWybuchy({ scena: new THREE.Scene(), U: { uNoc: uniform(0) }, ziarno: 11 });
  const R = nowe().RODZ;
  // Tempest
  let w = nowe();
  w.trafienieBroni('tempest', 0, 0, 80, 0, 1, -0.4, { wylot: [0, 30, 70] });
  let r = rodzaje(w, kam);
  assert.ok(r.smugi.has(R.LUK), 'łuki');
  assert.ok(r.kule.has(R.PLAZMA) && r.kule.has(R.BLYSK) && r.kule.has(R.PYL));
  assert.ok(!r.kule.has(R.OGIEN) && !r.kule.has(R.FALA), 'bez kuli ognia i fali');
  assert.ok(r.palety.has(1), 'odpryski jonowe');
  assert.equal(w.stats().trafienia.tempest, 1);
  // Yamato w budynek i w grunt
  w = nowe();
  w.trafienieBroni('yamato', 0, 0, 120, 0, 1, -0.4, { budynek: true });
  for (let k = 0; k < 40; k++) w.klatka(1 / 60, kam);      // ogień i dym z opóźnieniem
  r = rodzaje(w, kam);
  for (const x of [R.OGIEN, R.DYM, R.ZAR, R.PYL]) assert.ok(r.kule.has(x), `Yamato: rodzaj ${x}`);
  assert.ok(w.stats().pozaryZywe >= 1, 'pożar w wyrwie');
  w = nowe();
  w.trafienieBroni('yamato', 0, 0, 0.5, 0, 0.6, -0.8, { grunt: true });
  r = rodzaje(w, kam);
  for (const x of [R.BLYSK, R.FALA, R.PLAZMA, R.PIERSCIEN, R.ZAR]) assert.ok(r.kule.has(x), `Yamato w grunt: rodzaj ${x}`);
  assert.ok(r.smugi.has(R.ODLAMEK) && r.smugi.has(R.ISKRA));
  // Helios
  w = nowe();
  w.trafienieBroni('helios', 0, 0, 60, 0, 1, -0.5, {});
  r = rodzaje(w, kam);
  assert.ok(r.kule.has(R.ZAR), 'stopiony punkt');
  assert.ok(!r.kule.has(R.OGIEN) && !r.kule.has(R.FALA) && !r.smugi.has(R.LUK), 'bez wybuchu');
  assert.ok(r.palety.has(2), 'krople metalu');
  // pożar gaśnie, wyczyść zeruje wszystko
  w = nowe();
  w.trafienieBroni('yamato', 0, 0, 0.5, 0, 0, -1, { grunt: true });
  for (let k = 0; k < 60 * (TRAFIENIA.yamato.pozar.czasGrunt + 1); k++) w.klatka(1 / 60, kam);
  assert.equal(w.stats().pozaryZywe, 0, 'pożar zgasł');
  w.trafienieBroni('tempest', 0, 0, 50, 0, 1, 0, {});
  w.wyczysc();
  w.klatka(1 / 60, kam);
  assert.equal(w.stats().kule + w.stats().smugi, 0);
});

test('wyloty luf wg broni: cząstki dziedziczą prędkość okrętu', () => {
  const kam = kamera();
  const w = utworzWybuchy({ scena: new THREE.Scene(), U: { uNoc: uniform(0) }, ziarno: 3 });
  w.wylotLufy('yamato', 0, 0, 700, 1, 0, 0, 600, 0, 0);
  w.klatka(0.05, kam);
  const [kK] = w.siatki;
  const d = kK.geometry.getAttribute('iWyA').data.array;
  let minX = Infinity;
  for (let q = 0; q < kK.geometry.instanceCount; q++) if (d[12 * q + 5] === w.RODZ.BLYSK) minX = Math.min(minX, d[12 * q]);
  assert.ok(minX > 25, `błysk jedzie z okrętem (x ${minX.toFixed(1)} po 0,05 s przy 600 j/s)`);
  assert.equal(w.stats().wyloty, 1);
});

test('kratery: profil (misa, wał, spadek < tg 50° — promień widoku przecina misę raz), pierścienie, tylko na lądzie', () => {
  assert.ok(Math.abs(profilKrateru(0) + KRATERY.profil.g) < 1e-9);
  assert.ok(profilKrateru(1) > 0.07);
  assert.ok(profilKrateru(KRATERY.zasieg) < 1e-3);
  let maks = 0;
  for (let r = 0; r <= KRATERY.zasieg; r += 0.0005) maks = Math.max(maks, Math.abs(spadekKrateru(r)));
  assert.ok(maks < Math.tan((50 * Math.PI) / 180), `spadek ${maks.toFixed(3)}`);
  // pochodna zgodna z profilem
  for (const r of [0.3, 0.8, 0.99, 1.2, 1.7]) {
    const num = (profilKrateru(r + 1e-5) - profilKrateru(r - 1e-5)) / 2e-5;
    assert.ok(Math.abs(num - spadekKrateru(r)) < 1e-4, `dh/dρ przy ${r}`);
  }
  const kr = utworzKratery({ scena: new THREE.Scene(), U: { uNoc: uniform(0) }, czyLad: (x) => x < 1000 });
  assert.equal(kr.dodaj({ x: 0, y: 0, r: 24, zar: 1 }), true);
  assert.equal(kr.dodaj({ x: 2000, y: 0, r: 24 }), false, 'w wodzie bez krateru');
  assert.equal(kr.slad({ x: 5, y: 5, r: 3 }), true);
  for (let i = 0; i < KRATERY.duzeMax + 20; i++) kr.dodaj({ x: i, y: 0, r: 10 });
  assert.equal(kr.stats().duze, KRATERY.duzeMax, 'pierścień kraterów');
  assert.equal(kr.stats().male, 1, 'ślady osobno — kratery ich nie wypierają');
  assert.equal(kr.siatki[0].geometry.instanceCount, KRATERY.duzeMax);
  kr.wyczysc();
  assert.equal(kr.siatki[0].geometry.instanceCount + kr.siatki[1].geometry.instanceCount, 0);
});

test('WGSL kraterów: głębia misy z punktu na promieniu widoku, normalna z profilu, bez buforów storage', () => {
  const scena = new THREE.Scene();
  const sl = new THREE.DirectionalLight(0xffffff, 3);
  sl.castShadow = true;
  scena.add(sl);
  const kr = utworzKratery({ scena, U: { uNoc: uniform(0) } });
  kr.dodaj({ x: 10, y: 20, r: 22, zar: 1 });
  kr.slad({ x: 0, y: 0, r: 3 });
  const kam = kamera();
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  renderer.hasFeature = () => false;
  for (const m of kr.siatki) {
    const b = renderer.backend.createNodeBuilder(m, renderer);
    b.scene = scena; b.camera = kam; b.material = m.material;
    b.build();
    assert.equal((b.vertexShader.match(/var<storage/g) || []).length, 0);
    assert.ok(/krKq/.test(b.vertexShader), 'klip z punktu na promieniu widoku');
    assert.ok(/vec4<f32>\(\s*krKp\.x,\s*krKp\.y,\s*krKq\.z,\s*krKp\.w\s*\)/.test(b.vertexShader), 'xy z prawdziwej misy, głębia z naklejki');
    assert.ok(!/NaN/.test(b.vertexShader + b.fragmentShader));
  }
});

/** Atrapa wieży (jak `Turret` dema Atlasa): chłodzenie, błąd celowania, fire z lufami w świecie. */
function wieza(weaponId, x, y, z) {
  const root = new THREE.Object3D();
  root.position.set(x, y, z);
  const lufa = new THREE.Object3D();
  root.add(lufa);
  root.updateMatrixWorld(true);
  const cd = { railgun_mk2: 0.8, special_yamato_l: 5, laser_pd_mk1: 0.18 }[weaponId];
  return {
    weaponId, root, cool: 0, aimError: 0, model: { muzzleX: 10 }, barrels: [{ obj: lufa }],
    fire(cb, p, d) {
      if (this.cool > 0) return false;
      this.cool = cd;
      p.set(10, 0, 0).applyMatrix4(lufa.matrixWorld);
      d.set(1, 0, 0);
      cb(p, d, this, 0);
      return true;
    },
  };
}

test('strzelanie grupami: spust tylko grupy w ręku, parametry broni w trafieniu, Yamato — krater, Helios — wiązka od razu i ślad', () => {
  const kam = kamera();
  const okret = { wieze: [wieza('railgun_mk2', 0, 0, 700), wieza('railgun_mk2', 20, 0, 700), wieza('special_yamato_l', -50, 0, 710), wieza('laser_pd_mk1', 100, 50, 700), wieza('grad_launcher', 0, 40, 700)] };
  const trafienia = [];
  const zniszczenia = { trafienie: (o) => { trafienia.push(o); return { budynek: false, wylot: null, r: o.r }; } };
  const kraterySpis = [];
  const kratery = { dodaj: (o) => { kraterySpis.push(['krater', o]); return true; }, slad: (o) => { kraterySpis.push(['slad', o]); return true; } };
  const style = [];
  const wybuchy = { trafienieBroni: (s) => style.push(s), wylotLufy: () => {} };
  const bron = utworzBronWReku({ domyslna: 'tempest' });
  const strz = utworzStrzelanie({ scena: new THREE.Scene(), okret, zniszczenia, wybuchy, kratery, bron });
  assert.deepEqual(bron.lista().map((g) => [g.cyfra, g.id]), GRUPY_STRZALU.map((g) => [g.cyfra, g.id]));
  assert.equal(strz.wieze.length, 4, 'wyrzutnie rakiet nie są wieżami strzelania');
  const k = { dt: 1 / 60, kamera: kam, cel: new THREE.Vector3(0, 900, 0), budynek: null, zrodlo: 'grunt', stan: { vx: 0, vy: 0, vz: 0 }, okret };
  // Tempest w ręku: strzelają tylko Tempesty (2 wieże), pocisk leci ~0,14 s
  bron.spust(true);
  bron.klatka(k);
  bron.spust(false);
  assert.equal(strz.stats().grupy.tempest.strzaly, 2);
  assert.equal(strz.stats().grupy.yamato.strzaly, 0);
  for (let i = 0; i < 20; i++) bron.klatka(k);
  assert.equal(trafienia.length, 2);
  const T = BRON_STRZALU.railgun_mk2;
  assert.equal(trafienia[0].r, T.r);
  assert.equal(trafienia[0].glebokosc, T.glebokosc);
  assert.equal(trafienia[0].obrazenia, T.obrazenia);
  assert.ok(kraterySpis.every(([r]) => r === 'slad'), 'Tempest w grunt — ślad, bez krateru');
  assert.deepEqual([...new Set(style)], ['tempest']);
  // Yamato w ręku, cel w gruncie — krater z wałem i żarem
  trafienia.length = 0; kraterySpis.length = 0; style.length = 0;
  for (const t of okret.wieze) t.cool = 0;
  bron.wybierz('yamato');
  bron.spust(true);
  bron.klatka(k);
  bron.spust(false);
  for (let i = 0; i < 20; i++) bron.klatka(k);
  assert.equal(trafienia.length, 1);
  assert.equal(trafienia[0].obrazenia, BRON_STRZALU.special_yamato_l.obrazenia);
  assert.equal(trafienia[0].maxWyrwa, BRON_STRZALU.special_yamato_l.maxWyrwa);
  assert.equal(kraterySpis.length, 1);
  assert.equal(kraterySpis[0][0], 'krater');
  assert.equal(kraterySpis[0][1].zar, 1);
  assert.deepEqual(style, ['yamato']);
  // Helios: wiązka trafia w tej samej klatce, ślad w gruncie
  trafienia.length = 0; kraterySpis.length = 0; style.length = 0;
  bron.wybierz(6);
  bron.spust(true);
  bron.klatka(k);
  bron.spust(false);
  assert.equal(trafienia.length, 1, 'wiązka bez lotu');
  assert.equal(trafienia[0].J, 0, 'laser bez pchnięcia');
  assert.equal(strz.stats().wiazki, 1);
  assert.equal(kraterySpis[0][0], 'slad');
  assert.deepEqual(style, ['helios']);
  for (let i = 0; i < 10; i++) bron.klatka(k);
  assert.equal(strz.stats().wiazki, 0, 'impuls zgasł po czasie trwania');
  // odbudowa: pociski i wiązki znikają
  bron.wybierz('tempest');
  for (const t of okret.wieze) t.cool = 0;
  bron.spust(true); bron.klatka(k); bron.spust(false);
  assert.ok(strz.stats().wLocie > 0);
  bron.odbuduj();
  assert.equal(strz.stats().wLocie, 0);
});

test('linia ognia: odcinek przez pudło kadłuba z mapy — zablokowany, obok i pod — wolny; od wylotu pomija pierwsze jednostki', () => {
  // kadłub-pudło: x ∈ [−100, 100], y ∈ [−50, 50], spód −30, góra 30 (mapa jak buildHeightMap)
  const poz = [], ind = [];
  for (const z of [-30, 30]) for (const y of [-50, 50]) for (const x of [-100, 100]) poz.push(x, y, z);
  ind.push(0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6);
  const M = buildHeightMap(new Float32Array(poz), new Uint32Array(ind), 4);
  assert.equal(liniaPrzezKadlub(M, 0, 0, 45, 0, 0, -700), true, 'z pokładu pod okręt — przez kadłub');
  assert.equal(liniaPrzezKadlub(M, 0, 0, -45, 0, 0, -700), false, 'spod kadłuba w dół — wolna');
  assert.equal(liniaPrzezKadlub(M, 0, 40, 45, 0, 900, 45), false, 'na tej samej wysokości w bok — wolna');
  assert.equal(liniaPrzezKadlub(M, 0, 40, 45, 0, 900, -200), false, 'z pokładu przy burcie łagodnie w dół — nad krawędzią pokładu');
  assert.equal(liniaPrzezKadlub(M, 0, 40, 45, 0, 200, -700), true, 'z pokładu stromo w dół za burtę — przez krawędź pokładu');
  assert.equal(liniaPrzezKadlub(M, 0, 40, -45, 0, 200, 700), true, 'spod kadłuba stromo w górę za burtę — przez dno');
  assert.equal(liniaPrzezKadlub(M, 0, 0, 45, 0, 0, 900), false, 'w górę — wolna');
  assert.equal(liniaPrzezKadlub(M, -500, -500, 0, -400, -500, 0), false, 'poza rzutem kadłuba');
});

test('dolna bateria Bellatora (D3 — przeniesione z pokładu, te same id): na płytach dennych pełnej siatki; z góry pod okręt — przez kadłub, z dołu — wolna', async () => {
  const pelna = await siatkaBellatora(true);
  const S = buildHeightMap(pelna.position, pelna.index, 2);
  const spod = (x, y) => { const ix = Math.round((x - S.x0) / S.cell), iy = Math.round((y - S.y0) / S.cell); const v = S.bot[iy * S.W + ix]; return Number.isFinite(v) ? v : NaN; };
  const R = { railgun_mk2: 12, laser_pd_mk1: 8 };
  assert.equal(GNIAZDA_BELLATORA.length, 21, 'liczba wież bez zmian');
  const dolne = GNIAZDA_BELLATORA.filter((g) => g.strona === 'dol');
  assert.deepEqual(dolne.map((g) => g.id).sort(), ['heliosPd-15', 'heliosPd-16', 'tempest2-07', 'tempest2-08', 'tempest2-09', 'tempest2-10']);
  assert.ok(GNIAZDA_BELLATORA.some((g) => g.bron === 'special_yamato_l' && g.strona !== 'dol'), 'Yamato L na pokładzie');
  for (const g of dolne) {
    // w całym kole barbety pod spodem kadłuba; pierścień nie wyżej niż najniższy punkt spodu w kole (z zapasem 0,5 j.)
    let mn = Infinity;
    const r = R[g.bron];
    for (let dx = -r; dx <= r; dx += 1) for (let dy = -r; dy <= r; dy += 1) {
      if (dx * dx + dy * dy > r * r) continue;
      const v = spod(g.x + dx, g.y + dy);
      assert.ok(Number.isFinite(v), `${g.id}: koło barbety w rzucie kadłuba`);
      mn = Math.min(mn, v);
    }
    assert.ok(g.z <= mn + 0.5 && g.z >= mn - 3, `${g.id}: z ${g.z} przy spodzie ${mn.toFixed(1)}`);
  }
  // linia ognia na siatce LOD0 (strona): górna wieża (wylot 15 j. nad pokładem) pod okręt — przez kadłub; dolna — wolna
  const lod0 = await siatkaBellatora(false);
  const M = mapaKadluba({ position: lod0.position, index: lod0.index });
  for (const g of GNIAZDA_BELLATORA.filter((q) => q.bron === 'railgun_mk2' && q.strona !== 'dol')) {
    assert.equal(liniaPrzezKadlub(M, g.x, g.y, g.z + 15, g.x + 50, g.y, -700), true, `${g.id}: w dół przez kadłub`);
  }
  for (const g of dolne) {
    assert.equal(liniaPrzezKadlub(M, g.x, g.y, g.z - 12, g.x + 50, g.y, -700), false, `${g.id}: w dół wolna`);
    assert.equal(liniaPrzezKadlub(M, g.x, g.y, g.z - 12, g.x, g.y + Math.sign(g.y) * 1500, g.z - 12), false, `${g.id}: w bok za swoją burtę wolna`);
    // w poprzek płasko: rufowe (09–10, 15–16 — kil do −68 j.) zasłania kil (plan: trzeba celować 9–13° w dół); dziobowe
    // 07–08 (x 150, kil −37…−45 j.) przechodzą pod nim płasko (plan: 0°)
    if (g.x < 0) assert.equal(liniaPrzezKadlub(M, g.x, g.y, g.z - 12, g.x, -g.y * 12, g.z - 12), true, `${g.id}: w poprzek płasko — pod kilem nie przejdzie`);
  }
});
