// Światło wybuchów i strzałów na powierzchni planet: wspólny wzór z ringiem (`src/3d/swiatloWalki.js`), droga przez wierzchołek, cień wzgórz
// (`dema/planeta-seamless/cienWzgorz.js`) i przełącznik „dawne”. Kod kart liczy się w Node (`helpers/wgslNaJs.mjs`), bez GPU.
import './helpers/bezKarty.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BoxGeometry, Data3DTexture, DataTexture, FloatType, Matrix4, Mesh, MeshBasicNodeMaterial, PerspectiveCamera, Quaternion, Scene, StorageBufferAttribute, StorageTexture, Vector3, WebGPURenderer } from 'three/webgpu';
import { Fn, float, storage, textureStore, uniform, uvec2, vec3, vec4 } from 'three/tsl';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { pozaGalezia } from './helpers/pozaGalezia.mjs';
import { srodowisko, tlumacz } from './helpers/wgslNaJs.mjs';
import { GAS_LIGHT_OWNER_BASE } from '../src/3d/gas/gasVolume.js';
import { LightGrid } from '../src/3d/fx/lightGrid.js';
import { STROJENIE_WALKI, ZMIENNYCH_WALKI, kierunkiWalki, obejmijSwiatla, najsilniejszyBlysk, natezenieWalki, ramkaSwiatel, walkaZKierunkow } from '../src/3d/swiatloWalki.js';
import { SWIATLO_RINGU } from '../src/3d/ringStocznia/swiatloRingu.js';
import { BOK, ZOSTAJE, cienWzgorz } from '../dema/planeta-seamless/cienWzgorz.js';
import { MOC_WALKI, walkaPlanety } from '../dema/planeta-seamless/walkaTSL.js';
import { wysokoscWPunkcie } from '../dema/planeta-seamless/planeta.js';
import { gestyLas, rozpakujGestyLas } from '../dema/planeta-seamless/gestyLas.js';
import { nowaTrawa } from '../dema/planeta-seamless/trawa.js';
import { cienPokrycia } from '../dema/planeta-seamless/roslinnosc.js';
import { zOsrodkiem } from '../src/3d/osrodek/poleTSL.js';
import { zPluskiem } from '../src/3d/plusk/tafla.js';
import { wierzcholekRuin, zmienneRuin } from '../src/3d/ziemiaLot/miasto/materialRuin.js';
import { wierzcholekMaszyn } from '../src/3d/ziemiaLot/zniwiarze/materialMaszyn.js';

const A = atrapaGpu({ szer: 64, wys: 64 }), renderer = new WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst });
await renderer.init();

/** Kernel z TSL → funkcja () => vec3 policzona w Node z bieżącymi uniformami i buforami. */
function wNode(licz) {
  const cel = new StorageTexture(4, 1); cel.type = FloatType;
  const k = Fn(() => { textureStore(cel, uvec2(0, 0), vec4(licz(), 1)); })().compute(1);
  let f = null, wynik;
  return () => {
    renderer.compute(k);
    if (!f) { f = srodowisko(renderer, k, { get: () => ({ store: (id, w) => { wynik = w; } }) }); f.licz = tlumacz(f.kod); }
    f.licz(0, f.O);
    return wynik.slice(0, 3);
  };
}
/** Siatka z błyskami [[x, y, z], barwa, moc, zasięg]; położenia w scenie, `poczatek` — początek siatki. */
function siatka(blyski, grid = new LightGrid(), poczatek = [0, 0]) {
  grid.begin(...poczatek);
  for (const [p, b, moc, zasieg] of blyski) grid.add(p[0] - poczatek[0], p[1] - poczatek[1], p[2], zasieg, ...b.map((x) => x * moc));
  grid.build(-16000, -16000, 16000, 16000);
  return grid;
}
const RAKIETA = [[1, .72, .45], 6, 2200], YAMATO = [[.55, .85, 1], 18, 1100], DZIALO = [[1, .5, .2], 11, 760], GUNGNIR = [[1, .8, .55], 26, 2600];
let ziarno = 11;
const los = () => (ziarno = (ziarno * 16807) % 2147483647) / 2147483647;
const kierunek = () => { const z = 2 * los() - 1, a = 2 * Math.PI * los(), r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; };
const zgodne = (a, b, co, blad = 2e-3) => { for (let i = 0; i < 3; i++) assert.ok(Math.abs(a[i] - b[i]) <= blad * Math.max(1, Math.abs(b[i])), `${co}: ${a} zamiast ${b}`); };

/** Ten sam wzór w JS: jeden błysk [p, barwa, moc, zasięg] w punkcie P o normalnej N, oko w (0, 0, 0). */
function wzorzec(P, N, [p, b, moc, zasieg]) {
  const d = p.map((x, i) => x - P[i]), dl = Math.hypot(...d), x = dl / zasieg;
  if (x >= 1) return [0, 0, 0];
  const g = (a, c, t) => { const u = Math.min(1, Math.max(0, (t - a) / (c - a))); return u * u * (3 - 2 * u); };
  const oko = .14 + .86 * g(60, 700, Math.hypot(...p)), r2 = .12 * .12 * oko, blysk = (6 * r2 / (x * x + r2) + 1) * oko;
  const mu = d.reduce((s, c, i) => s + c / dl * N[i], 0), e = (1 - x * x) ** 2 / (4 * x * x + 1) * blysk * Math.min(1, Math.max(0, (mu + .12) / 1.12)) * moc * .38;
  const E = b.map((c) => c * e), m = Math.max(...E), s = m / (m / .8 + 1) ** .55;
  return m ? E.map((c) => Math.max(c / m, 1e-4) ** (s / (s + 1) * .9 + 1) * s) : E;
}

test('Światło walki: strojenie i wzór są jedne dla ringu i planet', () => {
  for (const [n, w] of Object.entries(STROJENIE_WALKI)) assert.equal(SWIATLO_RINGU[n], w, n);
  const blysk = [[300, 900, 700], ...GUNGNIR], grid = siatka([blysk]), P = uniform(new Vector3()), N = uniform(new Vector3()), moc = uniform(1);
  const licz = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc }));
  let jasne = 0;
  for (let i = 0; i < 60; i++) {
    const p = [los() * 4000 - 1500, los() * 4000 - 1000, los() * 1500 - 600], n = kierunek();
    P.value.set(...p); N.value.set(...n);
    const w = licz(); zgodne(w, wzorzec(p, n, blysk), 'wzór'); if (Math.max(...w) > .2) jasne++;
  }
  assert.ok(jasne > 10, 'próba trafia w plamę');
  moc.value = 0; P.value.set(300, 900, 500); N.value.set(0, 0, 1);
  assert.deepEqual(licz(), [0, 0, 0], 'bramka 0 — dawny obraz');
});

test('Światło walki: wierzchołek i piksel dają to samo co pętla w pikselu, dopóki reszta to jeden błysk', () => {
  const grid = siatka([[[300, 900, 700], ...GUNGNIR], [[-700, 200, 400], ...YAMATO]]), P = uniform(new Vector3()), N = uniform(new Vector3()), moc = float(1);
  const naBryle = (mu) => mu.add(.12).div(1.12).clamp(0, 1);
  const wprost = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc, padanie: naBryle }));
  const przezWierzcholek = wNode(() => {
    const v = Array.from({ length: ZMIENNYCH_WALKI }, () => vec4(0).toVar());
    kierunkiWalki(grid, { rel: P.sub(grid.camLocal).toVar(), moc }, v);
    return walkaZKierunkow(v, { N, padanie: naBryle });
  });
  for (let i = 0; i < 60; i++) {
    P.value.set(los() * 4000 - 2000, los() * 4000 - 2000, los() * 900 - 700); N.value.set(...kierunek());
    zgodne(przezWierzcholek(), wprost(), `punkt ${P.value.toArray().map(Math.round)}`, 6e-3);
  }
  // Miejsce oświetlone tylko przez słabsze światło: brak najsilniejszego nie może uciąć plamy.
  P.value.set(-1500, 200, 0); N.value.set(.6, 0, .8);
  siatka([[[2500, 2500, 700], ...GUNGNIR], [[-1200, 200, 300], ...YAMATO]], grid);
  assert.ok(Math.max(...przezWierzcholek()) > .1, 'sam błysk z reszty');
});

test('Światło walki: błyski różnych barw z jednej strony nie dają na wodzie jaśniejszej smugi niż pętla w pikselu', () => {
  // Trzy błyski przy jednym okręcie nad wodą. Osobno: najsilniejszy, w reszcie niebieski i pomarańczowy.
  const grid = siatka([[[0, 0, 300], [1, .72, .45], 6, 2200], [[30, 0, 300], ...YAMATO], [[0, 40, 290], [1, .5, .2], 11, 760]]), P = uniform(new Vector3(500, 0, 0)), os = uniform(new Vector3());
  const smuga = (f) => wNode(() => { const wynik = vec3(0).toVar(); f({ kierunek: os, wykladnik: float(20), wynik }); return wynik; });
  const zmienne = () => { const v = Array.from({ length: ZMIENNYCH_WALKI }, () => vec4(0).toVar()); kierunkiWalki(grid, { rel: P.sub(grid.camLocal).toVar(), moc: float(1) }, v); return v; };
  const wprost = smuga((odblask) => { const E = natezenieWalki(grid, { N: vec3(0, 0, 1), rel: P.sub(grid.camLocal), moc: float(1), odblask }); odblask.wynik.addAssign(E.mul(0)); });
  const przez = smuga((odblask) => { const E = walkaZKierunkow(zmienne(), { N: vec3(0, 0, 1), odblask }); odblask.wynik.addAssign(E.mul(0)); });
  const dlugosc = wNode(() => vec3(zmienne()[3].xyz.length()));
  assert.ok(dlugosc()[0] <= 1.0001, `średni kierunek dłuższy niż 1: ${dlugosc()[0]}`);
  for (const stopni of [0, 11, 30]) {
    const a = Math.atan2(300, -500) - stopni * Math.PI / 180;
    os.value.set(Math.cos(a), 0, Math.sin(a));
    const x = Math.max(...wprost()), y = Math.max(...przez());
    assert.ok(y < 1.35 * x + .01 && y > .6 * x, `${stopni}° od lustra: ${y} zamiast ${x}`);
  }
});

test('Światło walki: ramka reflektora obejmuje jego stożek, a nie całą kulę', () => {
  const grid = new LightGrid(), od = new Vector3(), po = new Vector3(), k = Math.cos(18 * Math.PI / 180);
  for (let i = 0; i < 40; i++) {
    const os = kierunek(), L = [los() * 500, los() * 500, los() * 500];
    grid.begin(0, 0); grid.add(...L, 3900, 1, 1, 1, .5, ...os, k, .99, 0, 0, 3); obejmijSwiatla(grid, od, po);
    // Punkty na brzegu wycinka kuli leżą w ramce, a ramka nie jest większa niż trzeba.
    const bok = new Vector3(...os).cross(new Vector3(...kierunek())).normalize(), krawedz = new Vector3(-1e9, -1e9, -1e9);
    for (let a = 0; a < 360; a += 3) for (const s of [0, .5, 1]) {
      const kat = s * 18 * Math.PI / 180, p = new Vector3(...os).multiplyScalar(Math.cos(kat)).addScaledVector(bok.clone().applyAxisAngle(new Vector3(...os), a * Math.PI / 180), Math.sin(kat)).multiplyScalar(3900).add(new Vector3(...L));
      for (const c of 'xyz') { assert.ok(p[c] > od[c] - 2 && p[c] < po[c] + 2, `${c}: ${p[c]} poza ${od[c]}…${po[c]}`); krawedz[c] = Math.max(krawedz[c], p[c]); }
    }
    for (const [j, c] of ['x', 'y', 'z'].entries()) assert.ok(po[c] < Math.max(krawedz[c], L[j]) + 60, `ramka za szeroka: ${po[c]} zamiast ${krawedz[c]}`);
  }
  siatka([[[0, 0, 0], ...RAKIETA]], grid); obejmijSwiatla(grid, od, po);
  assert.deepEqual([...od, ...po], [-2200, -2200, -2200, 2200, 2200, 2200], 'błysk świeci dookoła');
});

test('Światło walki: najsilniejszy błysk klatki, bez reflektorów i lamp okrętów', () => {
  const grid = siatka([[[10, 20, 30], ...RAKIETA], [[400, 500, 600], ...GUNGNIR]]), v = new Vector3();
  grid.add(1, 2, 3, 14000, 9, 9, 9, .8, 1, 0, 0, .8, .9, 1);              // reflektor: stożek
  grid.add(4, 5, 6, 9000, 9, 9, 9, .5, 0, 0, -1, -2, 0, 0, 0, 7);         // lampa okrętu 7
  grid.add(7, 8, 9, 2700, 26, 26, 26, .5, 0, 0, -1, -2, 0, 0, 0, GAS_LIGHT_OWNER_BASE + 1);   // błysk z dymem wystrzału
  najsilniejszyBlysk(grid, v);
  assert.deepEqual(v.toArray(), [7, 8, 9]);
  grid.begin(0, 0); najsilniejszyBlysk(grid, v);
  assert.ok(v.z > 1e8, 'bez świateł nic nie pasuje');
  assert.equal(ramkaSwiatel(grid), ramkaSwiatel(grid), 'jedne uniformy na siatkę');
});

test('Światło walki na planecie: osie styczne obracają się do sceny, liść przepuszcza światło, „dawne” gasi wszystko', () => {
  // Planeta stoi bokiem: góra miejsca to oś X sceny. Oko 500 m nad gruntem, błysk 300 m nad nim.
  const obrot = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)));
  const grid = siatka([[[-200, 0, 0], ...GUNGNIR]]), u = { wys: uniform(500) }, w = walkaPlanety(grid, u), lok = uniform(new Vector3()), N = uniform(new Vector3());
  w.klatka(obrot);
  const barwa = vec3(.05, .1, .02), licz = (f) => wNode(() => f());
  const skala = licz(() => w.bryla({ lok, n: N, barwa, reszta: vec3(0) })), roslina = (o) => licz(() => { const w = walkaPlanety(grid, u, null, Array.from({ length: ZMIENNYCH_WALKI }, () => vec4(0).toVar())); w.wierzcholek(lok); return w.rosliny({ n: N, barwa, reszta: vec3(0), ...o }); }), lisc = roslina({}), kora = roslina({ liscie: 0 });
  const x = (f, p, n) => { lok.value.set(...p); N.value.set(...n); return Math.max(...f()); };
  const pod = x(skala, [0, 0, 0], [0, 0, 1]), bok = x(skala, [900, 0, 0], [0, 0, 1]), tyl = x(skala, [0, 0, 0], [0, 0, -1]);
  assert.ok(pod > 2 * bok && bok > 0, `pod błyskiem ${pod}, 900 m dalej ${bok}`);
  assert.ok(tyl > .03 * pod && tyl < .2 * pod, `zbocze odwrócone ciemne, nie czarne: ${tyl} wobec ${pod}`);
  siatka([[[-200, 0, 0], [1, .85, .6], 90, 4500]], grid);
  const tylBomby = x(skala, [0, 0, 0], [0, 0, -1]), jasna = licz(() => w.bryla({ lok, n: N, barwa: vec3(.5), reszta: vec3(0) }));
  assert.ok(tylBomby < .25 * x(skala, [0, 0, 0], [0, 0, 1]), `bomba nie rozświetla ścian odwróconych: ${tylBomby}`);
  assert.ok(x(jasna, [0, 0, 0], [0, 0, 1]) < 1.15, 'jasny pył pod bombą nie robi z kadru białej kartki');
  siatka([[[-200, 0, 0], ...GUNGNIR]], grid);
  assert.ok(x(lisc, [0, 0, 0], [0, 0, -1]) > 2 * x(kora, [0, 0, 0], [0, 0, -1]), 'światło przechodzi przez liść');
  assert.ok(x(skala, [600, 0, 0], [-1, 0, 0]) > 2 * x(skala, [600, 0, 0], [1, 0, 0]), 'ściana zwrócona do błysku jaśniejsza');
  MOC_WALKI.value = 0;
  try { assert.equal(x(skala, [0, 0, 0], [0, 0, 1]), 0); } finally { MOC_WALKI.value = 1; }
});

/** Cień wzgórz na sztucznym terenie: grań wysoka na 200 m wzdłuż osi N przy E = 400, wszędzie indziej płasko. Oko 1000 m nad gruntem. */
function wzgorza({ teren = (xy) => xy.x.sub(400).abs().div(60).oneMinus().max(0).mul(200), planeta } = {}) {
  const W = cienWzgorz(teren, planeta);
  const os = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
  let programy = null;
  const policz = () => {
    programy ??= W.kernele.map((k) => { const s = srodowisko(renderer, k, { get: () => null }); return { O: s.O, f: tlumacz(s.kod) }; });
    for (const { O, f } of programy) for (let i = 0; i < BOK * BOK; i++) f(i, O);
  };
  /** `oko` w scenie, `wys` metrów nad gruntem w osiach `osie`. */
  const klatka = (grid, dt, oko, wys, osie, baza) => { const byla = W.krok(renderer, grid, oko, wys, ...osie, dt, baza); if (byla) policz(); return byla; };
  /** Oko 1000 m nad punktem (ox, oy) gruntu na z = 0. */
  const krok = (grid, dt = .016, ox = 0, oy = 0) => klatka(grid, dt, { x: ox, y: oy, z: 1000 }, 1000, os);
  return { W, krok, klatka };
}

test('Cień wzgórz: grań zasłania grunt za sobą, a wyżej nad nim światło widać', () => {
  const { W, krok } = wzgorza(), grid = siatka([[[0, 0, 100], ...GUNGNIR]]), P = uniform(new Vector3()), N = uniform(new Vector3(0, 0, 1)), wl = uniform(1);
  const zCieniem = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc: float(1), cien: W.hak() })), bez = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc: float(1) }));
  assert.equal(krok(grid), false, 'pierwsza klatka: światło mogło być pociskiem');
  assert.equal(krok(grid), true, 'stoi w miejscu, więc dostaje mapę');
  for (let i = 0; i < 8; i++) krok(grid);
  assert.equal(W.stan.waga, 1);
  const udzial = (x, y, z, n = [0, 0, 1]) => { P.value.set(x, y, z); N.value.set(...n); return Math.max(...zCieniem()) / Math.max(...bez()); };
  assert.ok(udzial(-600, 0, 0) > .97 && udzial(200, 300, 0) > .97, 'bez przeszkody bez zmian');
  assert.ok(udzial(700, 0, 0) < 1.6 * ZOSTAJE ** .6, `za granią cień: ${udzial(700, 0, 0)}`);
  assert.ok(udzial(700, 0, 400, [-1, 0, 0]) > .97, 'ściana wyżej niż cień jest jasna');
  assert.ok(udzial(700, 0, 120, [-1, 0, 0]) < .5, 'niżej na tej samej ścianie cień');
  // Kamera odlatuje, mapa zostaje w miejscu świata, choć osie i oko są już inne.
  const mapy = W.licznik.map;
  krok(grid, .016, 60, -40);
  assert.equal(W.licznik.map, mapy, 'nieruchome światło nie liczy mapy co klatkę');
  assert.ok(udzial(700, 0, 0) < 1.6 * ZOSTAJE ** .6 && udzial(-600, 0, 0) > .97);
  // Droga przez wierzchołek odejmuje to samo.
  const wierzcholek = wNode(() => { const v = Array.from({ length: ZMIENNYCH_WALKI }, () => vec4(0).toVar()); kierunkiWalki(grid, { rel: P.sub(grid.camLocal).toVar(), moc: wl, cien: W.hak() }, v); return walkaZKierunkow(v, { N }); });
  for (const p of [[700, 0, 0], [-600, 0, 0], [560, 200, 0]]) { P.value.set(...p); N.value.set(0, 0, 1); zgodne(wierzcholek(), zCieniem(), `wierzchołek ${p}`, .02); }
  // Kamień (piksel) i grunt pod nim (wierzchołek) mają w cieniu tę samą jasność, razem ze światłem odbitym.
  const odbite = .075, kamien = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc: float(1), odbite, cien: W.hak() }));
  const grunt = wNode(() => { const v = Array.from({ length: ZMIENNYCH_WALKI }, () => vec4(0).toVar()); kierunkiWalki(grid, { rel: P.sub(grid.camLocal).toVar(), moc: wl, cien: W.hak() }, v); return walkaZKierunkow(v, { N, odbite }); });
  for (const n of [[0, 0, 1], [1, 0, 0]]) { P.value.set(700, 0, 0); N.value.set(...n); zgodne(grunt(), kamien(), `w cieniu, normalna ${n}`, .003); }
});

test('Cień wzgórz: mapa zostaje na miejscu, gdy zmienia się początek siatki, oko i osie styczne', () => {
  // Góra miejsca to skos sceny. Grań stoi na wschód od błysku.
  const obrot = new Quaternion().setFromAxisAngle(new Vector3(.3, .8, -.52).normalize(), 1.1), osie = (q) => [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].map((v) => v.applyQuaternion(q));
  const { W, klatka } = wzgorza(), O = new Vector3(8200, -5100, 900), [E, Nn, Z] = osie(obrot), wScenie = (x, y, z) => O.clone().addScaledVector(E, x).addScaledVector(Nn, y).addScaledVector(Z, z);
  const blysk = [wScenie(0, 0, 100).toArray(), ...GUNGNIR], grid = siatka([blysk], new LightGrid(), [7000, -4000]), P = uniform(new Vector3()), N = uniform(Z.clone());
  const zCieniem = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc: float(1), cien: W.hak() })), bez = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc: float(1) }));
  const udzial = (...p) => { P.value.copy(wScenie(...p)).sub(new Vector3(grid.originX, grid.originY, 0)); return Math.max(...zCieniem()) / Math.max(...bez()); };
  for (let i = 0; i < 9; i++) klatka(grid, .016, wScenie(0, 0, 1000), 1000, [E, Nn, Z]);
  const przed = [udzial(700, 0, 0), udzial(-600, 0, 0), udzial(700, 0, 60), udzial(300, 900, 0)], mapy = W.licznik.map;
  assert.ok(przed[0] < 1.6 * ZOSTAJE ** .6 && przed[1] > .97, `cień w obróconych osiach: ${przed}`);
  // Kamera leci bokiem, więc osie skręcają się razem z punktem pod okiem, a siatka świateł dostaje nowy początek.
  const inne = osie(new Quaternion().setFromAxisAngle(Nn, .004).multiply(obrot)), oko = wScenie(150, -80, 0).addScaledVector(inne[2], 1040);
  siatka([blysk], grid, [8350, -5500]); klatka(grid, .016, oko, 1040, inne);
  assert.equal(W.licznik.map, mapy, 'nieruchome światło nie liczy mapy');
  for (const [i, x] of [udzial(700, 0, 0), udzial(-600, 0, 0), udzial(700, 0, 60), udzial(300, 900, 0)].entries()) assert.ok(Math.abs(x - przed[i]) < .01, `punkt ${i}: ${x} zamiast ${przed[i]}`);
});

test('Cień wzgórz: dwa błyski w jednym miejscu to jedno światło, bez względu na kolejność w siatce', () => {
  const { W, krok } = wzgorza(), grid = new LightGrid(), zar = [[0, 0, 100], [1, .5, .18], 3, 900], jasny = [[0, 0, 100], [1, .72, .45], 16, 2200];
  const P = uniform(new Vector3()), N = uniform(new Vector3(0, 0, 1)), zCieniem = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc: float(1), cien: W.hak() })), bez = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc: float(1) }));
  const wagi = [];
  for (let i = 0; i < 10; i++) { siatka(i % 2 ? [zar, jasny] : [jasny, zar], grid); krok(grid); if (i) wagi.push(W.stan.waga); }
  assert.deepEqual(wagi, wagi.map(() => 1), 'cień nie mruga');
  assert.equal(W.licznik.map, 1); assert.equal(W.S.poz.value.w, 2200, 'zasięg z mocniejszego');
  P.value.set(700, 0, 0); assert.ok(Math.max(...zCieniem()) / Math.max(...bez()) < 1.6 * ZOSTAJE ** .6, 'oba błyski gasną za granią');
  // Jasny błysk gaśnie pierwszy, żar trzyma ten sam cień.
  siatka([zar], grid); krok(grid);
  assert.equal(W.stan.waga, 1); assert.equal(W.S.poz.value.w, 900);
  assert.ok(Math.max(...zCieniem()) / Math.max(...bez()) < 1.6 * ZOSTAJE ** .6, 'sam żar też');
  // Drugi wybuch kilkaset metrów dalej nie bierze cienia z cudzej mapy.
  siatka([zar, [[900, 0, 100], ...RAKIETA]], grid); krok(grid);
  assert.ok(Math.max(...zCieniem()) / Math.max(...bez()) > .9, 'światło za granią świeci normalnie');
});

test('Cień wzgórz: światło poniżej gruntu z mapy świeci z powierzchni, a wał je zasłania', () => {
  const wal = (xy) => xy.x.sub(300).abs().div(40).oneMinus().max(0).mul(45), { W, krok } = wzgorza({ teren: wal }), grid = siatka([[[0, 0, -25], ...GUNGNIR]]), P = uniform(new Vector3()), N = uniform(new Vector3(0, 0, 1));
  const zCieniem = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc: float(1), cien: W.hak() })), bez = wNode(() => natezenieWalki(grid, { N, rel: P.sub(grid.camLocal), moc: float(1) }));
  krok(grid); krok(grid);
  const udzial = (x, z, n) => { P.value.set(x, 0, z); N.value.set(...n); return Math.max(...zCieniem()) / Math.max(...bez()); };
  assert.ok(udzial(-150, 0, [1, 0, 0]) > .8 && udzial(-300, 0, [1, 0, 0]) > .8, `ściana wykopu widzi ogień: ${udzial(-150, 0, [1, 0, 0])}, ${udzial(-300, 0, [1, 0, 0])}`);
  assert.ok(udzial(700, 0, [-1, 0, 0]) < .6, `za wałem cień: ${udzial(700, 0, [-1, 0, 0])}`);
});

test('Cień wzgórz: kto dostaje mapę', () => {
  const klatki = (ustaw, n, dt, W = wzgorza(planetaMala)) => { const wagi = [], grid = new LightGrid(); for (let i = 0; i < n; i++) { siatka(ustaw(i, i * dt), grid); W.krok(grid, dt); wagi.push(W.W.stan.waga); } return { map: W.W.licznik.map, wagi, stan: W.W.stan }; };
  const planetaMala = { planeta: { R: 1.7e6, szczyt: 2000 } };
  // Pocisk: liczy się prędkość, nie droga na klatkę.
  for (const v of [3000, 9000]) for (const hz of [60, 120, 240]) assert.equal(klatki((i, t) => [[[-1000 + v * t, 0, 100], [.05, 1.1, 1.6], 2.2, 430]], Math.round(hz / 5), 1 / hz).map, 0, `pocisk ${v} m/s, ${hz} kl/s`);
  // Stojący błysk dostaje cień także wtedy, gdy obok leci silniejsze światło.
  const obok = klatki((i, t) => [[[-3000 + 12000 * t, 0, 100], [.5, 1, 1], 9, 760], [[500, 500, 80], [1, .8, .5], 4, 600]], 12, 1 / 60);
  assert.equal(obok.stan.x, 500); assert.ok(obok.wagi.slice(1).every((w) => w === 1), 'cień stojącego: ' + obok.wagi);
  // Błysk na okręcie, który leci razem z kamerą, stoi względem oka.
  const zOkretem = wzgorza(), grid = new LightGrid();
  for (let i = 0; i < 6; i++) { siatka([[[i * 25, 0, 100], ...RAKIETA]], grid); zOkretem.krok(grid, 1 / 60, i * 25, 0); }
  assert.equal(zOkretem.W.stan.waga, 1, 'okręt 1500 m/s');
  // Wysoko nad najwyższą górą światło nie sięga gruntu i nie zabiera mapy błyskowi przy ziemi.
  assert.equal(klatki(() => [[[0, 0, 5000], [1, .8, .5], 14, 500]], 6, 1 / 60).map, 0, 'błysk 5 km nad gruntem');
  assert.equal(klatki(() => [[[0, 0, 5000], [1, .8, .5], 90, 900], [[200, 0, 60], ...DZIALO]], 6, 1 / 60).stan.x, 200, 'mapa dla błysku przy ziemi');
  // Nowy błysk ma cień od razu, a stary, który przejął mapę po silniejszym, ściemnia zbocza stopniowo.
  const stary = klatki((i) => [...(i < 6 ? [[[0, 0, 100], ...GUNGNIR]] : []), [[3000, 0, 100], ...RAKIETA]], 14, 1 / 60);
  assert.equal(stary.wagi[1], 1); assert.equal(stary.wagi[6], 0, 'pierwsza klatka starego światła: ' + stary.wagi);
  assert.ok(stary.wagi[8] > 0 && stary.wagi[8] < 1 && stary.wagi[13] === 1, 'cień dochodzi stopniowo: ' + stary.wagi);
});

test('Cień wzgórz: pocisk w locie mapy nie dostaje, silniejszy błysk przejmuje ją po zgaszeniu cienia, a gasnący trzyma do końca', () => {
  const { W, krok } = wzgorza(), grid = new LightGrid();
  for (let i = 0; i < 6; i++) { siatka([[[i * 200, 0, 100], [.6, .9, 1], 9, 520]], grid); krok(grid); }
  assert.equal(W.licznik.map, 0, 'pocisk');
  const slaby = [[0, 0, 100], ...RAKIETA], mocny = [[300, 900, 200], ...GUNGNIR];
  siatka([slaby], grid); krok(grid); krok(grid); krok(grid);
  assert.ok(W.stan.gotowe && W.stan.x === 0);
  siatka([slaby, mocny], grid);
  const wagi = [];
  for (let i = 0; i < 12 && W.stan.x === 0; i++) { krok(grid); wagi.push(W.stan.waga); }
  assert.equal(W.stan.x, 300, 'mapę ma teraz silniejszy');
  assert.ok(wagi.length > 2 && wagi.some((w) => w > 0 && w < 1), 'cień słabszego gasł, a nie zniknął: ' + wagi);
  // Błysk gasnący poniżej progu nadal ma cień, bo bez niego rozjaśniałby miejsca, które były ciemne.
  siatka([[[300, 900, 200], [1, .8, .55], .3, 2600]], grid); krok(grid);
  assert.ok(W.stan.czynne && W.S.poz.value.w === 2600);
  grid.begin(0, 0); grid.build(-1, -1, 1, 1); krok(grid);
  assert.equal(W.S.poz.value.w, 0, 'bez świateł człon się nie liczy');
  // Reflektory i lampy okrętów cienia wzgórz nie mają.
  grid.begin(0, 0); grid.add(0, 0, 100, 3000, 30, 30, 30, .5, 0, 0, -1, -2, 0, 0, 0, 5); grid.build(-16000, -16000, 16000, 16000);
  krok(grid); krok(grid);
  assert.equal(W.stan.czynne, false);
});

test('Cień wzgórz: mapa zna wykop i wał po okręcie, bez fal i podmuchu dysz', () => {
  const kod = { grunt: () => {}, odksztalc: () => {} }, haki = zPluskiem(zOsrodkiem({ grunt: () => {}, barwa: () => {}, rosliny: () => {} }, kod), { grunt: () => {}, fale: () => {}, barwa: () => {} });
  assert.deepEqual(haki.ksztalt, kod);
  let wKernelu;
  for (const [ladowisko, ma] of [[haki, haki.ksztalt], [null, null]]) {
    wysokoscWPunkcie({ start: float(1), log: float(1), ladowisko }, vec3(1).xy, (u) => { wKernelu = u; return vec3(0); });
    assert.equal(wKernelu.ladowisko, ma);
    assert.ok(wKernelu.walka === null && wKernelu.zOrbity === null);
  }
});

/** Las i trawa Planety 21 ze światłem walki, bez siewu: kępy, drzewa i zagajniki wpisuje do buforów test. */
function rosliny(zWalka = true) {
  const obraz = () => { const t = new DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; }, tex3 = () => { const t = new Data3DTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };
  const os = (x, y, z) => uniform(new Vector3(x, y, z)), kamera = new PerspectiveCamera(50, 1.8, 1, 9000); kamera.updateMatrixWorld();
  const u = { E: os(1, 0, 0), N: os(0, 1, 0), Z: os(0, 0, 1), baza: uniform(0), wys: uniform(300), sun: os(0, 0, 1), czas: uniform(0), kamera, sianie: { wolno: () => false, plat() {} } };
  const grid = siatka([]), walka = walkaPlanety(grid, u), pogoda = { cien: () => float(1), widok: (lok, barwa, w) => w ? barwa.add(w) : barwa, walka: zWalka ? walka : undefined };
  const bin = readFileSync('assets/las/buk.bin'), zestaw = rozpakujGestyLas(JSON.parse(readFileSync('assets/las/buk.json', 'utf8')), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length), { liscie: obraz(), obrazki: obraz(), obrazkiN: obraz() });
  const pomoc = { odstepSiatki: (d) => d.mul(.01), wagaSiatki: () => float(1), atmosfera: () => vec3(.5), adresOktawy: (u2, d) => d }, korony = cienPokrycia(u, 920), p = { R: 5675000 };
  return { grid, walka, L: gestyLas(p, u, zestaw, obraz(), pogoda, korony, korony, pomoc), T: nowaTrawa(p, u, { chmury: tex3() }, pogoda, korony, pomoc) };
}
/** Kernel, który zaczyna od `atomicLoad`, policzony w Node dla podanych numerów. Liczniki list — `ile` po kolei. */
function kernelRoslin(k, ile) {
  renderer.compute(k);
  // Bufory roślin nie mają nazw, więc wchodzą po numerze wiązania z kodu.
  const puste = { load: () => [0, 0, 0, 0], sample: () => [0, 0, 0, 0] }, stan = renderer._nodes.getForCompute(k), s = { kod: stan.computeShader, O: { uniformy: {}, bufory: {}, tekstury: {} } };
  for (const [, nr, grupa, n] of s.kod.matchAll(/@binding\( (\d+) \) @group\( (\d+) \)\s*var<storage[^>]*> (\w+)/g)) s.O.bufory[n] = stan.bindings[grupa].bindings[nr].nodeUniform.value.array;
  for (const b of stan.bindings.flatMap((g) => g.bindings)) {
    if (b.uniforms) for (const x of b.uniforms) Object.defineProperty(s.O.uniformy, x.name, { get: () => x.getValue() });
    else if (b.isSampledTexture) s.O.tekstury[b.name] = puste;
  }
  let nr = 0;
  const wartosci = {}, kod = s.kod.replace(/let (nodeConst\d+) = atomicLoad[^;]*;/g, (_, n) => { wartosci[n] = `${ile[nr++]}u`; return ''; }).replace(/atomicLoad\([^;]*?\]\s*\)/g, () => `${ile[nr++]}u`).replace(/nodeConst\d+/g, (n) => wartosci[n] ?? n);
  assert.equal(nr, ile.length, 'liczniki kernela');
  assert.ok((s.kod.match(/var<storage/g) || []).length <= 8, 'bufory storage kernela');
  const f = tlumacz(kod), bufor = (dl) => Object.values(s.O.bufory).find((b) => b.length === dl);
  return { bufor, licz: (...numery) => { renderer.compute(k); for (const i of numery) f(i, s.O); } };
}

test('Światło walki w kernelu: kępa liczy to samo co wierzchołek, choć w kernelu nie ma kamery', () => {
  const grid = siatka([[[300, 900, 300], ...GUNGNIR], [[-700, 200, 250], ...YAMATO]], new LightGrid(), [50, 30]), u = { wys: uniform(500) }, oko = new Vector3(120, -80, 500), lok = uniform(new Vector3()), N = uniform(new Vector3(0, 0, 1));
  const zmienne = () => Array.from({ length: ZMIENNYCH_WALKI }, () => vec4(0).toVar()), barwa = vec3(.05, .1, .02), reszta = vec3(0);
  const zKernela = wNode(() => { const w = walkaPlanety(grid, u); return w.rosliny({ n: N, barwa, reszta, zrodlo: w.kepa(lok) }); }), zWierzcholka = wNode(() => { const w = walkaPlanety(grid, u, null, zmienne()); w.wierzcholek(lok); return w.rosliny({ n: N, barwa, reszta }); });
  const w = walkaPlanety(grid, u); w.klatka(new Quaternion());
  assert.equal(w.wKernelu(oko), true);
  let jasne = 0;
  for (let i = 0; i < 30; i++) {
    lok.value.set(los() * 2400 - 1200, los() * 2400 - 1200, los() * 60); N.value.set(...kierunek());
    // Wierzchołek dostaje oko z kamery passa, kernel z `wKernelu`. Kamera sprzed klatki w kernelu nie może nic zmienić.
    grid.camLocal.value.set(oko.x - grid.originX, oko.y - grid.originY, oko.z);
    const dobre = zWierzcholka(); grid.camLocal.value.set(9e5, 0, 0);
    const wynik = zKernela(); zgodne(wynik, dobre, `kępa ${i}`, 1e-4); if (Math.max(...wynik) > .02) jasne++;
  }
  assert.ok(jasne > 8, 'próba trafia w plamę');
  MOC_WALKI.value = 0; try { assert.equal(w.wKernelu(oko), false, '„dawne” kerneli nie uruchamia'); } finally { MOC_WALKI.value = 1; }
  grid.begin(0, 0); assert.equal(w.wKernelu(oko), false, 'bez świateł też nie');
});

test('Światło walki na nowym lesie i trawie: kernele oświetlają drzewa, zagajniki bez skoku na granicy i kępy w tym samym miejscu bufora', () => {
  const { grid, walka, L, T } = rosliny(), kernele = [], zbierz = { renderer: { compute: (k) => kernele.push(...k) } }, oko = new Vector3(0, 0, 300);
  walka.klatka(new Quaternion()); siatka([[[0, 0, 120], ...GUNGNIR]], grid); assert.ok(walka.wKernelu(oko));
  L.swiatlo.warm(zbierz); T.swiatlo.warm(zbierz);
  const [drzewa, zagajniki, ...pietra] = kernele, jasno = (b, i) => Math.max(...[0, 1, 2].map((k) => b[16 * i + k] + b[16 * i + 8 + k]));
  // Drzewo za ostatnim licznika nie jest liczone.
  const D = kernelRoslin(drzewa, [3]), wej = D.bufor(65536 * 16);
  let wyj = null; for (const [i, x] of [200, 900, 200, 200].entries()) wej.set([x, 0, 0, 1], 16 * i);
  const przed = new Set([wej]); D.licz(0, 1, 2, 3);
  for (const b of buforyKernela(drzewa)) if (!przed.has(b) && b.length === 65536 * 16) wyj = b;
  assert.ok(jasno(wyj, 0) > 3 * jasno(wyj, 1) && jasno(wyj, 1) > 0 && jasno(wyj, 3) === 0, `drzewa ${[0, 1, 3].map((i) => jasno(wyj, i))}`);
  assert.ok(wyj[4] < -.5 && wyj[6] > .1, 'kierunek do błysku');
  // Dwa sąsiednie zagajniki: na wspólnej granicy mają prawie tę samą jasność, choć ich środki różnią się wyraźnie.
  const bok = 920 * 4 / 4.48 / 13, ILE_Z = zagajniki.count, Z = kernelRoslin(zagajniki, [2]), lista = Z.bufor(ILE_Z * 12);
  lista.set([250, 0, 0, .5, 0, 0, 1, 0], 0); lista.set([250 + bok, 0, 0, .5, 0, 0, 1, 0], 12); Z.licz(0, 1);
  const q = buforyKernela(zagajniki).find((b) => b.length === ILE_Z * 16), a = jasno(q, 0), b = jasno(q, 1), naGranicy = [a * Math.exp(q[7] * bok / 2), b * Math.exp(-q[16 + 7] * bok / 2)];
  assert.ok(a > 1.2 * b, `środki ${a} i ${b}`);
  assert.ok(Math.abs(naGranicy[0] / naGranicy[1] - 1) < .05, `na granicy ${naGranicy}`);
  assert.ok(Math.abs(q[15]) < 1e-3, 'wzdłuż drugiej osi bez zmiany');
  // Trawa: bliskie kępy od początku listy, dalsze od końca. Dokłada się do słońca, a udział źdźbeł (w) zostaje.
  for (const k of pietra) {
    const ILE = k.count, K = kernelRoslin(k, [1, 1]), t = K.bufor(ILE * 12);
    for (const i of [0, 1, ILE - 2, ILE - 1]) t.set([150, 0, 0, .5, .1, .1, .1, .7, 0, 0, 0, .3], 12 * i);
    K.licz(0, 1, ILE - 2, ILE - 1);
    assert.ok(t[4] > .4 && Math.abs(t[7] - .7) < 1e-6, `${k.name}: ${t.slice(4, 8)}`);
    assert.deepEqual([...t.slice(12 * (ILE - 1), 12 * ILE)], [...t.slice(0, 12)], 'koniec listy');
    for (const i of [1, ILE - 2]) assert.ok(Math.abs(t[12 * i + 4] - .1) < 1e-6, 'poza listą bez zmian');
  }
});
/** Bufory storage kernela, także te, które powstają dopiero przy budowie. */
function buforyKernela(k) { return renderer._nodes.getForCompute(k).bindings.flatMap((g) => g.bindings).filter((b) => b.isStorageBuffer).map((b) => b.nodeUniform.value.array); }

test('Nowy las i trawa w WGSL: wierzchołek nie chodzi po światłach, a bez światła walki kod go nie zna', () => {
  for (const zWalka of [true, false]) {
    const { L } = rosliny(zWalka);
    for (const o of L.obiekty) {
      const b = renderer.backend.createNodeBuilder(o, renderer); Object.assign(b, { material: o.material, scene: new Scene(), camera: new PerspectiveCamera() }); b.context.material = o.material; b.build();
      const v = b.vertexShader, f = b.fragmentShader;
      assert.ok(!/fxGrid/.test(v + f), `${o.name}: pętla po światłach`);
      assert.equal(/walka/i.test(v), zWalka, o.name);
      assert.ok((v.match(/var<storage/g) || []).length <= 8, `${o.name}: bufory storage`);
      assert.deepEqual([...pozaGalezia(v), ...pozaGalezia(f)], [], o.name);
    }
  }
});

test('Ruiny i maszyny: razem ze światłem walki najwyżej 8 buforów storage w wierzchołku', () => {
  const bufor = (typ, krok) => (nazwa) => storage(new StorageBufferAttribute(new Float32Array(16 * krok), krok), typ, 16).toReadOnly().setName(nazwa), u32 = bufor('uint', 1), v4 = bufor('vec4', 4), lista = bufor('uvec2', 2);
  const grid = siatka([[[0, 0, 100], ...GUNGNIR]]), w = walkaPlanety(grid, { wys: uniform(500) }, cienWzgorz((xy) => xy.x.mul(0)));
  const materialy = {
    ruiny: () => wierzcholekRuin({ sciany: u32('ruinySciany'), bloki: v4('ruinyBloki'), dzielnice: v4('ruinyDzielnice') }, lista('ruinyLista'), zmienneRuin()),
    maszyny: () => wierzcholekMaszyn({ wierzcholki: u32('maszynyW'), indeksy: u32('maszynyI'), obiekty: v4('maszynyO'), czesci: v4('maszynyC') }, lista('maszynyLista'), float(0), null)
  };
  for (const [n, zrob] of Object.entries(materialy)) {
    const mat = new MeshBasicNodeMaterial(); mat.positionNode = Fn(() => { const lok = zrob(); w.wierzcholek(lok); return lok; })();
    const b = renderer.backend.createNodeBuilder(new Mesh(new BoxGeometry(), mat), renderer); Object.assign(b, { material: mat, scene: new Scene(), camera: new PerspectiveCamera() }); b.context.material = mat; b.build();
    const ile = (b.vertexShader.match(/var<storage/g) || []).length;
    assert.ok(ile <= 8 && b.vertexShader.includes('wzgorzaMapa') && b.vertexShader.includes('fxGridLights'), `${n}: ${ile} buforów`);
  }
});

test('Grunt planet w WGSL: światło liczy wierzchołek, a bez niego (dema) kod shadera go nie zna', () => {
  const kat = mkdtempSync(join(tmpdir(), 'walka-')), skrypt = fileURLToPath(new URL('../scripts/webgpu/wgsl-planety.mjs', import.meta.url));
  const zbuduj = (walka) => {
    const out = join(kat, walka ? 'z' : 'bez').replaceAll('\\', '/');
    execFileSync(process.execPath, ['--no-warnings', skrypt, '--tryby', 'regolit', '--grunt', '1', '--out', out, ...(walka ? ['--walka', '1'] : [])], { stdio: 'pipe', cwd: fileURLToPath(new URL('..', import.meta.url)) });
    const [f, v] = readdirSync(join(out, 'regolit')).sort().map((n) => readFileSync(join(out, 'regolit', n), 'utf8'));
    return { v, f };
  };
  try {
    const { v, f } = zbuduj(true), dawne = zbuduj(false);
    assert.ok(v.includes('fxGridLights') && v.includes('walkaPlanetyMoc') && v.includes('wzgorzaMapa'));
    assert.ok(!f.includes('fxGridLights') && f.includes('vWalka0'), 'piksel czyta gotowe światło');
    for (const kod of [v, f]) { assert.ok((kod.match(/var<storage/g) || []).length <= 8, 'bufory storage na etap'); assert.deepEqual(pozaGalezia(kod), []); }
    for (const kod of [dawne.v, dawne.f]) assert.ok(!/[Ww]alka|fxGrid|wzgorza/.test(kod), 'demo bez zmian');
  } finally { rmSync(kat, { recursive: true, force: true }); }
});
