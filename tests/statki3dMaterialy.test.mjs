// GENERATOR STATKÓW 3D — moduł obrazu dema (dema/statki-3d/obraz/: materialy.js, okret.js, kamera.js, scena.js).
// Testy w Node, bez GPU i bez czasu ściany:
//   • MATERIAŁY: trzy materiały (jeden graf na rodzaj), wartości per klucz kontraktu w uniformach obiektu; WGSL buduje
//     się dla każdego rodzaju (renderer.backend.createNodeBuilder), ten sam kod dla dwóch kluczy jednego rodzaju,
//     pochodne ekranu raz i przed haszami, bez gałęzi we wzorze, wyjścia poboczne przypisane przed odczytem;
//   • OKRĘT: siatki po (warstwa, materiał), jeden bufor z przeplotem, naprawa zerowych normalnych, warstwy, rozbiór,
//     kula na osi obrotu, zwalnianie przy przebudowie;
//   • KAMERA: baza z BRIEF § 4, cały okręt w kadrze, zoom do punktu, głębia = kula okrętu;
//   • SCENA: kierunek słońca, bryła cienia = kula, bias z teksela, cień gaszony intensywnością.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { ALBEDO_MAX, KOMOREK_MAX, NASTAWY_MATERIALOW, RODZAJE, WIERSZE, WIERSZE_ZLOMU, utworzMaterialy } from '../dema/statki-3d/obraz/materialy.js';
import { OkretObraz, ROZBIOR, WARSTWY_DOMYSLNE } from '../dema/statki-3d/obraz/okret.js';
import { KameraOkretu } from '../dema/statki-3d/obraz/kamera.js';
import { NASTAWY_SCENY, utworzScene } from '../dema/statki-3d/obraz/scena.js';

// Tabela z kontraktu (pisana równolegle); gdy pliku nie ma — te same klucze i kształt wpisu (USTALENIE WSPÓLNE).
const KLUCZE = ['pancerz', 'pancerzNadbudowka', 'pancerzCiemny', 'maszynownia', 'stal', 'stalCiemna', 'miedz', 'kabel', 'zolty',
  'okno', 'lampaCzerwona', 'lampaZielona', 'lampaBiala', 'zar'];
const ZAPAS = {
  pancerz: { rodzaj: 'pancerz', barwa: [0.631, 0.604, 0.552], szorstkosc: 0.62, metal: 0, emisja: 0 },
  pancerzNadbudowka: { rodzaj: 'pancerz', barwa: [0.687, 0.665, 0.617], szorstkosc: 0.58, metal: 0, emisja: 0 },
  pancerzCiemny: { rodzaj: 'pancerz', barwa: [0.22, 0.19, 0.15], szorstkosc: 0.68, metal: 0.15, emisja: 0 },
  maszynownia: { rodzaj: 'metal', barwa: [0.06, 0.054, 0.045], szorstkosc: 0.66, metal: 0.8, emisja: 0 },
  stal: { rodzaj: 'metal', barwa: [0.361, 0.337, 0.292], szorstkosc: 0.5, metal: 0.75, emisja: 0 },
  stalCiemna: { rodzaj: 'metal', barwa: [0.045, 0.04, 0.037], szorstkosc: 0.5, metal: 0.9, emisja: 0 },
  miedz: { rodzaj: 'metal', barwa: [0.242, 0.114, 0.058], szorstkosc: 0.5, metal: 1, emisja: 0 },
  kabel: { rodzaj: 'metal', barwa: [0.021, 0.02, 0.019], szorstkosc: 0.82, metal: 0, emisja: 0 },
  zolty: { rodzaj: 'metal', barwa: [0.584, 0.323, 0.027], szorstkosc: 0.6, metal: 0, emisja: 0 },
  okno: { rodzaj: 'emisja', barwa: [0.521, 0.863, 1], szorstkosc: 0.3, metal: 0, emisja: 3 },
  lampaCzerwona: { rodzaj: 'emisja', barwa: [1, 0.07, 0.04], szorstkosc: 0.4, metal: 0, emisja: 5 },
  lampaZielona: { rodzaj: 'emisja', barwa: [0.08, 1, 0.22], szorstkosc: 0.4, metal: 0, emisja: 5 },
  lampaBiala: { rodzaj: 'emisja', barwa: [1, 0.93, 0.8], szorstkosc: 0.4, metal: 0, emisja: 5 },
  zar: { rodzaj: 'emisja', barwa: [1, 0.5, 0.18], szorstkosc: 0.5, metal: 0, emisja: 8 }
};
const kontrakt = await import('../dema/statki-3d/gen/kontrakt.js').catch(() => null);
const MATERIALY = kontrakt?.MATERIALY ?? ZAPAS;
const WARSTWY = kontrakt?.WARSTWY ?? WARSTWY_DOMYSLNE;

/** Prostopadłościan jako Czesc: 24 wierzchołki, płaskie normalne, lico: wierzch 0, boki 2, spód 4. */
function pudlo(warstwa, material, a, b, id = 1) {
  const sciany = [
    [[0, 0, 1], [[a[0], a[1], b[2]], [b[0], a[1], b[2]], [b[0], b[1], b[2]], [a[0], b[1], b[2]]], 0],
    [[0, 0, -1], [[a[0], b[1], a[2]], [b[0], b[1], a[2]], [b[0], a[1], a[2]], [a[0], a[1], a[2]]], 4],
    [[1, 0, 0], [[b[0], a[1], a[2]], [b[0], b[1], a[2]], [b[0], b[1], b[2]], [b[0], a[1], b[2]]], 2],
    [[-1, 0, 0], [[a[0], b[1], a[2]], [a[0], a[1], a[2]], [a[0], a[1], b[2]], [a[0], b[1], b[2]]], 2],
    [[0, 1, 0], [[b[0], b[1], a[2]], [a[0], b[1], a[2]], [a[0], b[1], b[2]], [b[0], b[1], b[2]]], 2],
    [[0, -1, 0], [[a[0], a[1], a[2]], [b[0], a[1], a[2]], [b[0], a[1], b[2]], [a[0], a[1], b[2]]], 2]
  ];
  const pos = [], nor = [], dane = [], idx = [];
  sciany.forEach(([n, rogi, lico], s) => {
    for (const r of rogi) { pos.push(...r); nor.push(...n); dane.push(0.2, 0.9, id, lico); }
    idx.push(s * 4, s * 4 + 1, s * 4 + 2, s * 4, s * 4 + 2, s * 4 + 3);
  });
  return { warstwa, material, pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx), dane: new Float32Array(dane) };
}

/** Mały okręt: 612 × 377 × 100 j. (BRIEF § 2), części we wszystkich warstwach i rodzajach. */
function okretProbny() {
  return {
    spec: { klucz: 'test', ziarno: 1 },
    bounds: { min: [-306, -188.5, -56], max: [306, 188.5, 44] },
    czesci: [
      pudlo('pancerz', 'pancerz', [-306, -188.5, 30], [306, 188.5, 44], 1),
      pudlo('pancerz', 'pancerz', [-100, -60, 30], [100, 60, 44], 2),
      pudlo('pancerz', 'pancerzNadbudowka', [-200, -40, 30], [-100, 40, 44], 3),
      pudlo('szkielet', 'stal', [-300, -4, -20], [300, 4, -12], 0),
      pudlo('systemy', 'miedz', [-200, 20, 0], [200, 26, 6], 0),
      pudlo('rdzen', 'maszynownia', [-306, -188.5, -56], [306, 188.5, -30], 0),
      pudlo('detal', 'stalCiemna', [0, 0, 30], [20, 20, 44], 0),
      pudlo('emisja', 'okno', [-150, -41, 34], [-140, -40, 38], 0),
      pudlo('emisja', 'lampaCzerwona', [100, 188, 10], [102, 189, 11], 0)
    ],
    semantyka: { masy: [], plyty: [], rowy: { wezly: [], odcinki: [] }, wregi: [], gniazda: [] }
  };
}

// WGSL bez GPU (wzór tests/turretBatch3D.test.mjs).
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.shadowMap.enabled = true;                  // jak strona: siatki odbierają cień słońca 
renderer.shadowMap.type = THREE.PCFShadowMap;
const scenaTestu = utworzScene();
function zbudujWGSL(siatka) {
  const b = renderer.backend.createNodeBuilder(siatka, renderer);
  b.material = siatka.material;
  b.scene = scenaTestu.scena;
  b.camera = new THREE.OrthographicCamera();
  const lightsNode = renderer.lighting.getNode(b.scene, b.camera);
  lightsNode.setLights([scenaTestu.slonce, scenaTestu.wypelnienie]);
  b.lightsNode = lightsNode;
  b.context.material = siatka.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader, builder: b };
}
/**
 * Okręt próbny z materiałami. Do porównań „ten sam graf = ten sam kod” odbiór cienia jest wyłączony: kod węzła cienia
 * three numeruje zmienne i uniformy inaczej w każdym osobnym NodeBuilderze (renderer buduje stan RAZ na klucz obiektu
 * renderu i dzieli go między siatki — test buduje każdą siatkę osobno). Budowę z cieniem sprawdza osobna asercja.
 */
function okretDoWGSL() {
  const materialy = utworzMaterialy(MATERIALY);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  okret.zbuduj(okretProbny());
  for (const s of okret.siatki) s.receiveShadow = false;
  const siatka = (nazwa) => okret.siatki.find((s) => s.name === nazwa);
  return { materialy, okret, siatka };
}

test('statki3d/materiały: trzy materiały na cały okręt, klucze kontraktu trafiają w swój rodzaj, wartości liniowe w uniformach obiektu', () => {
  for (const k of KLUCZE) assert.ok(MATERIALY[k], `kontrakt: brak materiału „${k}”`);
  const M = utworzMaterialy(MATERIALY);
  assert.deepEqual(Object.keys(M.rodzaje).sort(), [...RODZAJE].sort());
  assert.equal(new Set(Object.values(M.rodzaje)).size, 3);
  for (const k of Object.keys(MATERIALY)) {
    const d = M.dla(k);
    assert.equal(d.znany, true);
    assert.equal(d.material, M.rodzaje[MATERIALY[k].rodzaj], `${k}: materiał rodzaju ${MATERIALY[k].rodzaj}`);
    // barwa bez konwersji sRGB (kontrakt podaje liniowo)
    assert.ok(Math.abs(d.wartosci.barwa.r - MATERIALY[k].barwa[0]) < 1e-6 && Math.abs(d.wartosci.barwa.b - MATERIALY[k].barwa[2]) < 1e-6, `${k}: barwa liniowa`);
    assert.ok(Math.abs(d.wartosci.par.y - MATERIALY[k].metal) < 1e-6 && Math.abs(d.wartosci.par.z - MATERIALY[k].emisja) < 1e-6);
    assert.equal(d.wartosci.par.w, 0);
  }
  const obcy = M.dla('nie-ma-takiego');
  assert.equal(obcy.znany, false);
  assert.equal(obcy.material, M.rodzaje.metal);
  // jasność: biel pancerza w słońcu pod progiem bloomu gry 0,9 — pokład (słońce 34° nad płaszczyzną) ok. połowy skali,
  // a wszystko, co jaśniejsze (połać i faza zwrócone do słońca, odblask), łagodnie ściska sufit wyjścia materiału
  const poklad = (ALBEDO_MAX * NASTAWY_SCENY.slonceMoc * Math.sin((NASTAWY_SCENY.el * Math.PI) / 180)) / Math.PI;
  assert.ok(poklad > 0.25 && poklad < 0.5, `słońce na pokładzie ${poklad.toFixed(2)} (reszta do ~0,55 z nieba)`);
  assert.ok(NASTAWY_MATERIALOW.sufit <= 0.86 && NASTAWY_MATERIALOW.sufit > NASTAWY_MATERIALOW.kolanoPancerza + 0.1, 'sufit wyjścia pod progiem bloomu 0,9');
  assert.ok(NASTAWY_MATERIALOW.kolanoPancerza >= 0.55, 'pokład w słońcu (~0,55) poniżej kolana — bez spłaszczenia');
  assert.ok(M.nastawy.sufit.value === NASTAWY_MATERIALOW.sufit && M.nastawy.kolanoMetalu.value === NASTAWY_MATERIALOW.kolanoMetalu);
  // światło: słońce ciepłe (R > G > B), niebo i wypełnienie neutralne albo ciepłe — nie niebieskie
  const [sr, sg, sb] = NASTAWY_SCENY.slonceBarwa;
  assert.ok(sr > sg && sg > sb && sr - sb >= 0.2, 'słońce ciepłe');
  for (const b of [NASTAWY_SCENY.wypelnienieBarwa, NASTAWY_SCENY.nieboZenit]) assert.ok(b[0] >= b[1] && b[1] >= b[2], 'wypełnienie i niebo nie są niebieskie');
  // metal: szorstkość z kontraktu idzie do materiału bez dolnej granicy (miedź i stal 0,45–0,5 — linia odblasku na rurze)
  for (const k of ['miedz', 'stal', 'stalCiemna']) {
    assert.ok(MATERIALY[k].szorstkosc >= 0.45 && MATERIALY[k].szorstkosc <= 0.5, `${k}: szorstkość z wzoru`);
    assert.ok(Math.abs(M.dla(k).wartosci.par.x - MATERIALY[k].szorstkosc) < 1e-6);
  }
  assert.equal(NASTAWY_MATERIALOW.szorstkoscMetaluMin, undefined, 'bez dolnej granicy szorstkości metali');
  // wymiary wzoru z ułamków L = 612 (wzor.md § 8): linia 0,0012–0,0018 L, pole 0,04–0,10 L, obwódka 0,008–0,012 L
  assert.ok(NASTAWY_MATERIALOW.linia >= 0.7 && NASTAWY_MATERIALOW.linia <= 1.1, 'linia podziału 0,7–1,1 j.');
  assert.ok(NASTAWY_MATERIALOW.panelX * 0.6 >= 24 && NASTAWY_MATERIALOW.panelX * 1.5 <= 68, 'pola paneli wzdłuż ~24–61 j.');
  assert.ok(NASTAWY_MATERIALOW.panelY * 1.5 <= 61 && NASTAWY_MATERIALOW.panelY * 0.6 >= 15, 'pasy paneli');
  assert.ok(NASTAWY_MATERIALOW.rama >= 4.9 && NASTAWY_MATERIALOW.rama <= 7.4, 'obwódka 0,008–0,012 L od krawędzi');
  assert.ok(NASTAWY_MATERIALOW.liniaCienka < 0.8 && NASTAWY_MATERIALOW.jasnoscLiniiCienkiej > NASTAWY_MATERIALOW.jasnoscLinii + 0.15, 'dwa rodzaje linii');
  // emitery ponad progiem, bez wartości rzędu setek
  for (const k of Object.keys(MATERIALY)) {
    if (MATERIALY[k].rodzaj !== 'emisja') continue;
    assert.ok(MATERIALY[k].emisja > 1 && MATERIALY[k].emisja <= 16, `${k}: moc HDR ${MATERIALY[k].emisja}`);
  }
  assert.ok(NASTAWY_MATERIALOW.linia > 0.5 && NASTAWY_MATERIALOW.linia < 3, 'linia podziału 1–2 j.');
});

test('statki3d/materiały: WGSL buduje się dla każdego rodzaju; dwa klucze jednego rodzaju = ten sam materiał i ten sam kod', () => {
  const { materialy, siatka } = okretDoWGSL();
  const pancerz = siatka('pancerz/pancerz');
  const nadbudowka = siatka('pancerz/pancerzNadbudowka');
  const miedz = siatka('systemy/miedz');
  const stal = siatka('szkielet/stal');
  const okno = siatka('emisja/okno');
  const lampa = siatka('emisja/lampaCzerwona');
  for (const s of [pancerz, nadbudowka, miedz, stal, okno, lampa]) assert.ok(s, 'siatka okrętu próbnego');
  assert.equal(pancerz.material, nadbudowka.material);
  assert.equal(miedz.material, stal.material);
  assert.equal(okno.material, lampa.material);
  assert.notEqual(pancerz.userData.s3d, nadbudowka.userData.s3d);

  const wP = zbudujWGSL(pancerz);
  const wM = zbudujWGSL(miedz);
  const wE = zbudujWGSL(okno);
  for (const [nazwa, w, minF] of [['pancerz', wP, 8000], ['metal', wM, 4000], ['emisja', wE, 300]]) {
    assert.ok(w.vertex.length > 500 && w.fragment.length > minF, `${nazwa}: kod ${w.vertex.length} / ${w.fragment.length}`);
    assert.ok(!/NaN|undefined|Infinity/.test(w.vertex + w.fragment), `${nazwa}: bez NaN / undefined w WGSL`);
    assert.ok(/aDane/.test(w.vertex), `${nazwa}: atrybut aDane w etapie wierzchołków`);
    assert.equal(/aDane2/.test(w.vertex), nazwa === 'pancerz', `${nazwa}: układ płyty (aDane2) czyta tylko pancerz`);
    assert.ok(!/\bpow\s*\(/.test(w.fragment.slice(0, w.fragment.indexOf('DiffuseColor ='))) || nazwa === 'emisja', `${nazwa}: wzór bez pow()`);
  }
  // ten sam graf = ten sam kod; wartości materiału nie są wpisane w shader
  assert.equal(zbudujWGSL(nadbudowka).fragment, wP.fragment, 'pancerz: drugi klucz — ten sam kod');
  assert.equal(zbudujWGSL(stal).fragment, wM.fragment, 'metal: drugi klucz — ten sam kod');
  assert.equal(zbudujWGSL(lampa).fragment, wE.fragment, 'emisja: drugi klucz — ten sam kod');
  assert.equal(zbudujWGSL(pancerz).fragment, wP.fragment, 'ta sama siatka drugi raz — ten sam kod');

  // uniformy obiektu czytają wartości z siatki (onObjectUpdate), nie z materiału
  const obiektowe = (w, obiekt) => {
    const wynik = [];
    for (const n of w.builder.updateNodes) {
      if (!n.isUniformNode) continue;
      n.update({ object: obiekt, material: obiekt.material, scene: scenaTestu.scena, camera: w.builder.camera, renderer });
      wynik.push(n.value);
    }
    return wynik;
  };
  assert.ok(obiektowe(wP, pancerz).includes(pancerz.userData.s3d.barwa), 'uniform barwy = wartość siatki');
  assert.ok(obiektowe(wP, nadbudowka).includes(nadbudowka.userData.s3d.barwa), 'ten sam uniform, druga siatka — jej barwa');
  assert.ok(obiektowe(wM, stal).includes(stal.userData.s3d.par), 'metal: parametry z siatki');
  assert.ok(obiektowe(wE, lampa).includes(lampa.userData.s3d.barwa), 'emisja: barwa z siatki');

  // jak na stronie (siatki odbierają cień słońca): graf buduje się z węzłem cienia; emisja nie ma cienia ani otoczenia
  for (const s of [pancerz, miedz, okno]) s.receiveShadow = true;
  const cP = zbudujWGSL(pancerz), cM = zbudujWGSL(miedz), cE = zbudujWGSL(okno);
  assert.ok(/shadow/i.test(cP.fragment) && /shadow/i.test(cM.fragment), 'kod cienia w materiałach oświetlanych');
  assert.ok(!/NaN|undefined/.test(cP.fragment + cM.fragment + cE.fragment));
  assert.ok(!/shadow/i.test(cE.fragment), 'emisja bez cienia');
  assert.equal(materialy.rodzaje.emisja.lights, false);
  assert.ok(!/cubeUV|PMREM|bilinearCubeUV/i.test(wE.fragment), 'emisja nie próbkuje otoczenia');
});

test('statki3d/materiały: pancerz — pochodne raz i przed haszami, wzór bez gałęzi, wyjścia poboczne przypisane przed odczytem', () => {
  const { siatka } = okretDoWGSL();
  const { fragment } = zbudujWGSL(siatka('pancerz/pancerz'));
  const kod = fragment.slice(fragment.lastIndexOf('// code'));
  const koniecWzoru = kod.indexOf('DiffuseColor =');
  assert.ok(koniecWzoru > 0);
  // żywe zniszczenia (pole dziury z komórek, bez pochodnych i gałęzi) liczą się na początku funkcji barwy — wzór płyty
  // zaczyna się po przypisaniu ich wyniku (`s3dZywe`)
  const poczatekWzoru = kod.search(/\bs3dZywe\s*=[^=]/);
  assert.ok(poczatekWzoru > 0 && poczatekWzoru < koniecWzoru, 'żywe zniszczenia przed wzorem');
  const zywe = kod.slice(0, poczatekWzoru);
  assert.ok(!/\bdpd[xy]\s*\(/.test(zywe), 'żywe zniszczenia bez pochodnych');
  // jedyna gałąź: bramka stopni zniszczenia (`fizyka/rany.js`) — poza raną reszta członów ran się nie liczy (koszt GPU)
  assert.ok((zywe.match(/\bif\s*\(/g) || []).length <= 1, 'żywe zniszczenia: najwyżej jedna gałąź (bramka stopni zniszczenia)');
  const wzor = kod.slice(poczatekWzoru, koniecWzoru);
  // pochodne ekranu RAZ (współrzędna wzoru, pozycja, odległość od krawędzi płyty — po jednej parze dpdx / dpdy),
  // wszystkie przed pierwszym floor / fract (wiersze paneli), szumem i smoothstep
  assert.equal((wzor.match(/fwidth\s*\(/g) || []).length, 0, 'bez fwidth — pochodne jawne (potrzebna baza styczna)');
  const pochodne = [...wzor.matchAll(/\bdpd[xy]\s*\(/g)].map((m) => m.index);
  assert.equal((wzor.match(/\bdpdx\s*\(/g) || []).length, 3, 'trzy dpdx');
  assert.equal((wzor.match(/\bdpdy\s*\(/g) || []).length, 3, 'trzy dpdy');
  const ostatnia = Math.max(...pochodne);
  for (const slowo of ['floor(', 'fract(', 'smoothstep(']) {
    const i = wzor.indexOf(slowo);
    assert.ok(i > ostatnia, `pochodne przed „${slowo}”`);
  }
  // wektory styczne dzielone przez max(długość, eps) — nigdy normalize zera; wyznacznik z bezpieczną odwrotnością
  assert.ok((wzor.match(/\/\s*vec3<f32>\(\s*max\(\s*length\(/g) || []).length >= 3, 'baza styczna: dzielenie przez max(długość, eps)');
  assert.ok(/max\(\s*\(\s*nodeVar\d+\s*\*\s*nodeVar\d+\s*\)\s*,\s*1e-10\s*\)/.test(wzor), 'odwrotność wyznacznika z ograniczeniem');
  // układ płyty: współrzędna wzoru wybierana maską (mix), bez gałęzi; ziarno wzoru z układu
  assert.ok(/vS3dDane2/.test(wzor), 'wzór czyta układ płyty');
  // szum własny, wklejany: funkcje MaterialX three (z layoutem, wołające się nawzajem) zmieniają kolejność kodu
  // między budowami tego samego grafu (pułapka 35) — ten sam materiał dostawałby różne moduły GPU
  assert.ok(!/\bmx_\w+/.test(fragment), 'bez funkcji mx_* w WGSL');
  assert.ok(/max\(\s*\(\s*abs\([^)]*\)\s*\+\s*abs\([^)]*\)\s*\)\s*,\s*vec2<f32>\(\s*0\.0001/.test(wzor), 'ślad piksela nigdy 0');
  assert.ok(/max\(\s*\(\s*abs\([^)]*\)\s*\+\s*abs\([^)]*\)\s*\)\s*,\s*0\.0001\s*\)/.test(wzor), 'ślad piksela w poprzek krawędzi nigdy 0');
  // bez gałęzi (maski 0 / 1) — pochodna w rozbieżnej gałęzi jest w WGSL nieokreślona
  assert.ok(!/\bif\s*\(|\bswitch\b|\bloop\b|\bfor\s*\(/.test(wzor), 'wzór bez if / pętli');
  // smoothstep ze stałymi krawędziami: low < high
  for (const m of wzor.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)) {
    assert.ok(Number(m[1]) < Number(m[2]), `smoothstep(${m[1]}, ${m[2]}, …)`);
  }
  // wyjścia poboczne funkcji barwy: przypisanie przed każdym odczytem
  for (const nazwa of ['s3dNormalna', 's3dSzorstkosc', 's3dAo']) {
    const przypisanie = kod.search(new RegExp(`\\b${nazwa}\\s*=[^=]`));
    assert.ok(przypisanie >= 0, `${nazwa}: przypisanie`);
    const odczyty = [...kod.matchAll(new RegExp(`\\b${nazwa}\\b(?!\\s*=[^=])`, 'g'))].map((m) => m.index);
    assert.ok(odczyty.length >= 1, `${nazwa}: odczyt w dalszej części materiału`);
    assert.ok(Math.min(...odczyty) > przypisanie, `${nazwa}: odczyt po przypisaniu`);
  }
  // normalna po odchyleniu jest normalizowana; albedo ma sufit
  assert.ok(/s3dNormalna\s*=\s*normalize\(/.test(kod));
  // (styl 3 złomu: albedo po osmaleniu idzie też do property `s3dAlb` — światło otoczenia złomu w emisji)
  assert.ok(/(\w+) = mix\([^;]*s3dZywe\.y \);\s*s3dAlb = \1;\s*DiffuseColor = vec4<f32>\( \1, 1\.0 \)/.test(kod) && /clamp\([^;]*vec3<f32>\(\s*0\.68(,\s*0\.68,\s*0\.68)?\s*\)\s*\)/.test(kod), 'albedo z sufitem (na wierzchu osmalenie brzegu rany)');
  // sufit wyjścia: po przypisaniu Output wynik jest ściskany (kolano / sufit z uniformów), barwa zachowana
  const iOut = kod.search(/\bOutput\s*=[^=]/);
  const iWynik = kod.indexOf('output.color');
  assert.ok(iOut > 0 && iWynik > iOut, 'Output przypisany przed wynikiem');
  const koniec = kod.slice(iOut);
  // (wynik może iść przez mieszanie z maską pomiarową złomu — `mix(wynik, kolor klasy, maska)`, maska 0 = wynik)
  assert.ok(/max\(\s*Output\.xyz/.test(koniec) && /output\.color\s*=\s*(mix\(\s*)?vec4<f32>\(\s*\(\s*nodeVar\d+\s*\*/.test(koniec), 'wynik = barwa × ściśnięta jasność');
  // jedyna gałąź po wzorze: odrzucenie piksela brzegu dziury (fizyka, maska komórek) — po Output, przed sufitem
  const brzeg = /\bif\s*\([^{]*s3dKomorki[^{]*\)\s*\{\s*discard;\s*\}|\bif\s*\([^{]*\)\s*\{\s*discard;\s*\}/;
  assert.ok(brzeg.test(koniec) && /s3dZywe\.x/.test(koniec) && /v_s3dPozycja/.test(zywe) && /v_s3dKomorka/.test(zywe), 'odrzucenie brzegu dziury w wyjściu (wynik żywych zniszczeń)');
  assert.ok(!/discard/.test(wzor), 'wzór (pochodne) przed odrzuceniem');
  assert.ok(!/\bif\s*\(/.test(koniec.replace(brzeg, '')), 'sufit bez gałęzi');
  // metal: ten sam sufit, szorstkość bez dolnej granicy (żadnego max z uniformem przed przypisaniem szorstkości)
  const metal = zbudujWGSL(siatka('systemy/miedz')).fragment;
  const kodM = metal.slice(metal.lastIndexOf('// code'));
  assert.ok(/max\(\s*Output\.xyz/.test(kodM), 'metal: sufit wyjścia');
  const szorstM = kodM.slice(kodM.search(/s3dSzorstkosc\s*=/)).split('\n')[0];
  assert.ok(/clamp\(/.test(szorstM) && !/max\(/.test(szorstM), `metal: szorstkość z kontraktu bez dolnej granicy — ${szorstM.trim()}`);
});

test('statki3d/okręt: siatki po (warstwa, materiał), jeden bufor z przeplotem, cień, statystyki', () => {
  const materialy = utworzMaterialy(MATERIALY);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  const st = okret.zbuduj(okretProbny());
  // 9 części → 8 siatek (dwie płyty „pancerz” sklejone)
  assert.equal(st.czesci, 9);
  assert.equal(st.siatki, 8);
  assert.equal(st.rysunki, 8);
  assert.equal(st.trojkaty, 9 * 12);
  assert.equal(st.wierzcholki, 9 * 24);
  assert.deepEqual(st.uwagi, []);
  assert.equal(st.warstwy.pancerz.siatki, 2);
  assert.equal(st.warstwy.pancerz.trojkaty, 36);
  for (const s of okret.siatki) {
    const g = s.geometry;
    const a = [g.attributes.position, g.attributes.normal, g.attributes.aDane, g.attributes.aDane2, g.attributes.aKomorka, g.attributes.aKawalek];
    assert.ok(a.every((x) => x && x.isInterleavedBufferAttribute), `${s.name}: atrybuty z przeplotem`);
    assert.equal(new Set(a.map((x) => x.data)).size, 1, `${s.name}: jeden bufor wierzchołków (limit 8)`);
    assert.ok(a[0].data.array instanceof Float32Array && a[0].data.stride === 19);
    assert.deepEqual(a.map((x) => [x.itemSize, x.offset]), [[3, 0], [3, 3], [4, 6], [4, 10], [1, 14], [4, 15]]);
    assert.ok(g.index.array instanceof Uint32Array);
    assert.equal(Object.keys(g.attributes).length, 6, 'ten sam układ atrybutów w każdej siatce');
    // część bez przypięcia do komórek fizyki: komórka „brak” (−1) — zawsze widoczna w siatce okrętu
    assert.equal(g.attributes.aKomorka.getX(0), -1, `${s.name}: aKomorka domyślnie −1`);
    // część bez pola dane2 (pisana ręcznie): „bez układu płyty” — materiał rzutuje wzór sam
    const d2 = g.attributes.aDane2;
    assert.deepEqual([d2.getX(0), d2.getY(0), d2.getZ(0), d2.getW(0)], [0, 0, 1000, 0], `${s.name}: dane2 domyślne`);
    assert.ok(s.castShadow && s.receiveShadow && s.frustumCulled === false);
    assert.ok(g.boundingSphere && g.boundingSphere.radius > 300, 'jawna kula geometrii');
    assert.ok(s.userData.s3d && s.userData.s3d.barwa.isColor && s.userData.s3d.par.isVector4);
    assert.equal(s.parent, okret.warstwy[s.name.split('/')[0]]);
  }
  // sklejone płyty: indeksy drugiej części przesunięte o wierzchołki pierwszej, dane przepisane
  const p = okret.siatki.find((s) => s.name === 'pancerz/pancerz');
  assert.equal(p.geometry.index.count, 72);
  assert.equal(Math.max(...p.geometry.index.array), 47);
  assert.equal(p.geometry.attributes.aDane.getZ(0), 1);
  assert.equal(p.geometry.attributes.aDane.getZ(24), 2);
  assert.ok(Math.abs(p.geometry.attributes.aDane.getY(0) - 0.9) < 1e-6);
  assert.deepEqual(okret.bounds, { min: [-306, -188.5, -56], max: [306, 188.5, 44] });
  assert.equal(st.wierzcholkiZUkladem, 0);

  // część Z układem płyty: wartości przepisane do aDane2, złe pola naprawione, zła długość = część pominięta
  const zUkl = pudlo('pancerz', 'pancerz', [0, 0, 0], [10, 10, 10], 5);
  zUkl.dane2 = new Float32Array(24 * 4);
  for (let i = 0; i < 24; i++) zUkl.dane2.set([i, -i, 3.5, 5], i * 4);
  zUkl.dane2.set([NaN, 1, -2, 7.4], 4);          // u NaN → bez układu; odległość ujemna → brak krawędzi
  zUkl.dane2.set([1, 1, Infinity, -1], 8);       // odległość nieskończona → brak; ziarno ujemne → 0
  const zla = pudlo('pancerz', 'pancerzNadbudowka', [0, 0, 0], [1, 1, 1], 6);
  zla.dane2 = new Float32Array(7);
  const st2 = okret.zbuduj({ bounds: null, czesci: [zUkl, zla] });
  assert.equal(st2.siatki, 1);
  assert.ok(st2.uwagi.some((u) => /dane2/.test(u)), 'zła długość dane2 → część pominięta z uwagą');
  assert.ok(st2.naprawione.dane >= 4);
  const u2 = okret.siatki[0].geometry.attributes.aDane2;
  assert.deepEqual([u2.getX(0), u2.getY(0), u2.getZ(0), u2.getW(0)], [0, -0, 3.5, 5]);
  assert.deepEqual([u2.getX(5), u2.getY(5), u2.getZ(5), u2.getW(5)], [5, -5, 3.5, 5]);
  assert.deepEqual([u2.getX(1), u2.getY(1), u2.getZ(1), u2.getW(1)], [0, 0, 1000, 0]);
  assert.deepEqual([u2.getZ(2), u2.getW(2)], [1000, 0]);
  assert.equal(st2.wierzcholkiZUkladem, 22);
  for (const v of u2.data.array) assert.ok(Number.isFinite(v));
});

test('statki3d/okręt: zerowa normalna, złe dane i indeks poza częścią są naprawiane (bez NaN w shaderze), złe części pomijane z uwagą', () => {
  const okret = new OkretObraz({ materialy: utworzMaterialy(MATERIALY), warstwy: WARSTWY });
  const zla = pudlo('pancerz', 'pancerz', [0, 0, 0], [10, 10, 10], 5);
  zla.nor[0] = 0; zla.nor[1] = 0; zla.nor[2] = 0;         // zerowa normalna
  zla.nor[3] = 0; zla.nor[4] = 0; zla.nor[5] = 3;         // nieznormalizowana
  zla.dane[1] = NaN; zla.dane[4] = 7; zla.dane[6] = -3;   // AO NaN, ton poza zakresem, id ujemne
  zla.idx[0] = 999;                                       // trójkąt poza częścią
  const st = okret.zbuduj({
    bounds: null,
    czesci: [zla, { warstwa: 'pancerz', material: 'pancerz', pos: [0, 0, 0], nor: [0, 0, 1], idx: [0, 0, 0] },
      pudlo('nie-ma-warstwy', 'pancerz', [0, 0, 0], [1, 1, 1]), pudlo('detal', 'nie-ma-materialu', [0, 0, 0], [5, 5, 5])]
  });
  assert.equal(st.siatki, 2);
  assert.equal(st.naprawione.normalne, 1);
  assert.equal(st.naprawione.indeksy, 1);
  assert.ok(st.naprawione.dane >= 2);
  assert.equal(st.trojkaty, 11 + 12);
  assert.ok(st.uwagi.some((u) => /Float32Array/.test(u)), 'zwykłe tablice odrzucone');
  assert.ok(st.uwagi.some((u) => /nieznana warstwa/.test(u)));
  assert.ok(st.uwagi.some((u) => /nie-ma-materialu/.test(u)));
  assert.ok(st.uwagi.some((u) => /bounds/.test(u)));
  const g = okret.siatki.find((s) => s.name === 'pancerz/pancerz').geometry;
  const n = g.attributes.normal;
  assert.deepEqual([n.getX(0), n.getY(0), n.getZ(0)], [0, 0, 1]);
  assert.ok(Math.abs(n.getZ(1) - 1) < 1e-6, 'normalna znormalizowana');
  const d = g.attributes.aDane;
  assert.equal(d.getY(0), 1, 'AO NaN → odsłonięte');
  assert.equal(d.getX(1), 1, 'ton obcięty do 1');
  assert.equal(d.getZ(1), 0, 'id ujemne → 0');
  for (const v of g.attributes.position.data.array) assert.ok(Number.isFinite(v));
  // obrys policzony z pozycji
  assert.deepEqual(okret.bounds, { min: [0, 0, 0], max: [10, 10, 10] });
});

test('statki3d/okręt: warstwy, rozbiór (pancerz w górę, szkielet stoi, rdzeń w dół — płynnie), kula na osi obrotu, przebudowa zwalnia geometrie', () => {
  const materialy = utworzMaterialy(MATERIALY);
  const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
  okret.zbuduj(okretProbny());
  // warstwy
  assert.equal(okret.ustawWarstwe('pancerz', false), true);
  assert.equal(okret.ustawWarstwe('pancerz', false), false, 'bez zmiany — false');
  assert.equal(okret.warstwy.pancerz.visible, false);
  assert.equal(okret.statystyki().rysunki, 6);
  assert.equal(okret.statystyki().trojkaty, 108, 'trójkąty okrętu nie zależą od widoczności');
  okret.ustawWarstwe('pancerz', true);
  // rozbiór
  const H = 100;
  let poprzedni = -1;
  for (let i = 0; i <= 20; i++) {
    okret.ustawRozbior(i / 20);
    const z = okret.warstwy.pancerz.position.z;
    assert.ok(z >= poprzedni, 'pancerz jedzie w górę monotonicznie');
    assert.ok(z - poprzedni < 0.2 * 2 * H || i === 0, 'bez skoku');
    poprzedni = z;
    assert.equal(okret.warstwy.szkielet.position.z, 0, 'szkielet zostaje');
    assert.ok(okret.warstwy.rdzen.position.z <= 0, 'rdzeń w dół');
    assert.ok(okret.warstwy.detal.position.z >= okret.warstwy.pancerz.position.z, 'detal nad pancerzem');
    assert.ok(okret.warstwy.systemy.position.z <= okret.warstwy.pancerz.position.z, 'systemy pod pancerzem');
  }
  assert.ok(Math.abs(okret.warstwy.pancerz.position.z - ROZBIOR.pancerz * H) < 1e-9);
  assert.ok(Math.abs(okret.warstwy.rdzen.position.z - ROZBIOR.rdzen * H) < 1e-9);
  assert.equal(okret.ustawRozbior(1), false);
  assert.equal(okret.ustawRozbior(5), false, 'rozbiór obcięty do 1');
  // obrys i kula z rozbiorem; kula na osi obrotu obejmuje każdy róg przy każdym kursie
  const o = okret.obrys({ min: [0, 0, 0], max: [0, 0, 0] });
  assert.ok(o.min[2] < -56 - 100 && o.max[2] > 44 + 250);
  for (const t of [0, 0.5, 1]) {
    const k = { x: 9, y: 9, z: 9 };
    const r = okret.kula(k, t);
    assert.equal(k.x, 0); assert.equal(k.y, 0);
    const ob = okret.obrys({ min: [0, 0, 0], max: [0, 0, 0] }, t);
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? ob.max[0] : ob.min[0], y = i & 2 ? ob.max[1] : ob.min[1], z = i & 4 ? ob.max[2] : ob.min[2];
      assert.ok(Math.sqrt(x * x + y * y + (z - k.z) ** 2) <= r + 1e-6, 'róg obrysu w kuli');
    }
  }
  okret.ustawRozbior(0);
  assert.equal(okret.warstwy.pancerz.position.z, 0);
  // kurs
  assert.equal(okret.ustawKurs(0.5), true);
  assert.equal(okret.ustawKurs(0.5), false);
  assert.equal(okret.grupa.rotation.z, 0.5);
  // przebudowa: stare geometrie zwolnione, materiały te same (bez nowych pipeline'ów)
  const stare = okret.siatki.slice();
  let zwolnione = 0;
  for (const s of stare) s.geometry.addEventListener('dispose', () => { zwolnione++; });
  const matPrzed = stare[0].material;
  okret.zbuduj(okretProbny());
  assert.equal(zwolnione, stare.length);
  assert.ok(stare.every((s) => s.parent === null));
  assert.equal(okret.siatki.length, stare.length);
  assert.equal(okret.siatki[0].material, matPrzed);
  assert.equal(okret.statystyki().zwolnione, stare.length);
});

test('statki3d/kamera: baza z BRIEF § 4, cały okręt w kadrze przy każdym kursie i kącie, głębia = kula okrętu', () => {
  const kam = new KameraOkretu();
  kam.ustawOkno(1600, 900);
  const obrys = { min: [-306, -188.5, -56], max: [306, 188.5, 44] };
  const R = Math.sqrt(306 ** 2 + 188.5 ** 2 + 50 ** 2);
  kam.ustawKule(-6, R);
  const px = [0, 0];
  const v = new THREE.Vector3();
  for (const kat of [0, 40, 62, 70]) {
    for (const obrot of [0, 35, 155, 215, 300]) {
      const rad = (obrot * Math.PI) / 180;
      kam.ustaw({ kat }, false);
      kam.dopasuj(obrys, rad, { gora: 120 });
      assert.equal(kam.aktualizuj(1 / 60, rad), true, 'pierwsza klatka po zmianie — kamera się zmieniła');
      assert.equal(kam.wRuchu(), false, 'bez dojścia po ustawieniu od razu');
      const cam = kam.kamera;
      // baza: prawo (1, 0, 0), w przód (0, sin, −cos), góra (0, cos, sin)
      const s = Math.sin((kat * Math.PI) / 180), c = Math.cos((kat * Math.PI) / 180);
      const e = cam.matrixWorld.elements;
      const bliskie = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);
      bliskie(e[0], 1); bliskie(e[1], 0); bliskie(e[2], 0);
      bliskie(e[4], 0); bliskie(e[5], c); bliskie(e[6], s);
      bliskie(-e[8], 0); bliskie(-e[9], s); bliskie(-e[10], -c);
      // rogi: w oknie pod panelem (120 px), z marginesem; głębia w (near, far)
      let lewo = Infinity, prawo = -Infinity, gora = Infinity, dol = -Infinity;
      for (let i = 0; i < 8; i++) {
        const x = i & 1 ? obrys.max[0] : obrys.min[0], y = i & 2 ? obrys.max[1] : obrys.min[1], z = i & 4 ? obrys.max[2] : obrys.min[2];
        kam.naEkran(x, y, z, rad, px);
        lewo = Math.min(lewo, px[0]); prawo = Math.max(prawo, px[0]); gora = Math.min(gora, px[1]); dol = Math.max(dol, px[1]);
        // to samo przez macierze three (rzut ortho): NDC → piksele
        v.set(x * Math.cos(rad) - y * Math.sin(rad), x * Math.sin(rad) + y * Math.cos(rad), z).project(cam);
        assert.ok(Math.abs((v.x * 0.5 + 0.5) * 1600 - px[0]) < 1e-6 && Math.abs((0.5 - v.y * 0.5) * 900 - px[1]) < 1e-6, 'naEkran = macierze kamery');
        assert.ok(v.z > -1 && v.z < 1, `róg w bryle głębi (z NDC ${v.z})`);
      }
      assert.ok(lewo >= 0 && prawo <= 1600 && gora >= 120 && dol <= 900, `kadr ${kat}° / ${obrot}°: ${lewo.toFixed(0)}…${prawo.toFixed(0)} × ${gora.toFixed(0)}…${dol.toFixed(0)}`);
      // okręt wypełnia kadr: co najmniej jedna oś dotyka marginesu 6%
      const wypelnienie = Math.max((prawo - lewo) / 1600, (dol - gora) / 780);
      assert.ok(wypelnienie > 0.93 && wypelnienie < 0.95, `wypełnienie ${wypelnienie.toFixed(3)}`);
      // środek rzutu w środku wolnej części okna
      assert.ok(Math.abs((lewo + prawo) / 2 - 800) < 1e-6 && Math.abs((gora + dol) / 2 - (120 + 780 / 2)) < 1e-6);
      // środek kuli 2R przed kamerą, near / far ciasno wokół kuli
      v.set(0, 0, -6).applyMatrix4(cam.matrixWorldInverse);
      assert.ok(Math.abs(-v.z - 2 * R) < 1e-6, 'środek kuli 2R przed kamerą');
      assert.ok(cam.near < R && cam.near > 0.9 * R && cam.far > 3 * R && cam.far < 3.1 * R);
    }
  }
});

test('statki3d/kamera: zoom do miejsca pod kursorem trzyma punkt przez całe dojście; przesuw idzie za kursorem; dojście kończy się dokładnie', () => {
  const kam = new KameraOkretu();
  kam.ustawOkno(1600, 900);
  kam.ustawKule(0, 400);
  const rad = (35 * Math.PI) / 180;
  kam.ustaw({ kat: 40, zoom: 2, cel: [10, -20, 44] }, false);
  kam.aktualizuj(0, rad);
  // punkt pokładu (z = 44) pod kursorem (1200, 300): z odwrócenia rzutu
  const kursor = [1200, 300];
  const c = Math.cos((40 * Math.PI) / 180);
  const dxS = (kursor[0] - 800) / 2, dyS = ((450 - kursor[1]) / 2) / c;         // przesunięcie w świecie na płaszczyźnie z = cel.z
  const wx = dxS, wy = dyS;
  const P = [10 + wx * Math.cos(rad) + wy * Math.sin(rad), -20 - wx * Math.sin(rad) + wy * Math.cos(rad), 44];
  const px = [0, 0];
  kam.naEkran(P[0], P[1], P[2], rad, px);
  assert.ok(Math.abs(px[0] - kursor[0]) < 1e-9 && Math.abs(px[1] - kursor[1]) < 1e-9, 'punkt pod kursorem');
  kam.zoomWPunkcie(3, kursor[0], kursor[1]);
  let kroki = 0;
  while (kam.wRuchu() && kroki < 600) {
    kam.aktualizuj(1 / 60, rad);
    kam.naEkran(P[0], P[1], P[2], rad, px);
    assert.ok(Math.abs(px[0] - kursor[0]) < 1e-6 && Math.abs(px[1] - kursor[1]) < 1e-6, `krok ${kroki}: punkt został pod kursorem`);
    kroki++;
  }
  assert.ok(kroki > 3 && kroki < 600, `dojście w ${kroki} krokach`);
  assert.equal(kam.zoom, 6);
  assert.equal(kam.aktualizuj(1 / 60, rad), false, 'po dojściu kamera stoi');
  // przesuw: treść idzie za kursorem o tyle pikseli, ile mysz
  kam.naEkran(0, 0, 0, rad, px);
  const przed = px.slice();
  kam.przesun(37, -21);
  kam.aktualizuj(1 / 60, rad);
  kam.naEkran(0, 0, 0, rad, px);
  assert.ok(Math.abs(px[0] - przed[0] - 37) < 1e-6 && Math.abs(px[1] - przed[1] + 21) < 1e-6);
  // płynne dojście kąta: monotonicznie, kończy się na wartości zadanej
  kam.ustaw({ kat: 0 });
  let k0 = kam.kat;
  for (let i = 0; i < 600 && kam.wRuchu(); i++) { kam.aktualizuj(1 / 60, rad); assert.ok(kam.kat <= k0); k0 = kam.kat; }
  assert.equal(kam.kat, 0);
  // kąt 0 (prosto z góry): baza bez osobliwości
  const e = kam.kamera.matrixWorld.elements;
  assert.ok(Math.abs(e[5] - 1) < 1e-12 && Math.abs(e[10] - 1) < 1e-12 && e.every(Number.isFinite));
  // obrót okrętu: cel w układzie okrętu zostaje w środku kadru
  kam.ustaw({ cel: [100, 50, 0] }, false);
  for (const o of [0, 1, 2.5]) {
    kam.aktualizuj(0, o);
    kam.naEkran(100, 50, 0, o, px);
    assert.ok(Math.abs(px[0] - 800) < 1e-9 && Math.abs(px[1] - 450) < 1e-9);
  }
});

test('statki3d/scena: słońce z kierunku az / el, bryła cienia = kula okrętu, bias z teksela, cień gaszony intensywnością, stały zestaw świateł', () => {
  const sc = utworzScene({ mapaCienia: 4096 });
  const swiatla = [];
  sc.scena.traverse((o) => { if (o.isLight) swiatla.push(o); });
  assert.equal(swiatla.length, 2, 'słońce i wypełnienie — stały zestaw');
  assert.equal(sc.slonce.castShadow, true);
  assert.equal(sc.wypelnienie.castShadow, false);
  assert.equal(sc.slonce.shadow.mapSize.x, 4096);
  assert.equal(sc.slonce.shadow.autoUpdate, false);
  assert.ok(sc.scena.backgroundNode, 'tło z węzła');
  // domyślnie az 140, el 34 (BRIEF § 4): z góry-lewej kadru
  const d = sc.kierunek;
  assert.ok(Math.abs(d.length() - 1) < 1e-9);
  assert.ok(d.x < 0 && d.y > 0 && Math.abs(d.z - Math.sin((34 * Math.PI) / 180)) < 1e-9);
  // bryła cienia
  const R = 380;
  assert.equal(sc.dopasujCien(-6, R), true);
  assert.equal(sc.dopasujCien(-6, R), false);
  const c = sc.slonce.shadow.camera;
  const Rz = R * 1.02;
  assert.ok(Math.abs(c.right - Rz) < 1e-9 && Math.abs(c.left + Rz) < 1e-9 && Math.abs(c.top - Rz) < 1e-9);
  // słońce 2R od środka kuli, near / far obejmują kulę ciasno
  const odl = sc.slonce.position.distanceTo(new THREE.Vector3(0, 0, -6));
  assert.ok(Math.abs(odl - 2 * Rz) < 1e-6);
  assert.ok(c.near <= odl - Rz && c.near > odl - 1.1 * Rz && c.far >= odl + Rz && c.far < odl + 1.1 * Rz);
  assert.deepEqual(sc.slonce.target.position.toArray(), [0, 0, -6]);
  // macierz projekcji odświeżona (three nie woła tego po zmianie)
  assert.ok(Math.abs(c.projectionMatrix.elements[0] - 1 / Rz) < 1e-12);
  // teksel i bias: rowy 10–40 j. — odsunięcia rzędu ułamka j.
  const teksel = (2 * Rz) / 4096;
  assert.ok(Math.abs(sc.stan.teksel - teksel) < 1e-12 && teksel < 0.25);
  assert.ok(sc.slonce.shadow.bias < 0 && Math.abs(sc.slonce.shadow.bias * (c.far - c.near)) <= 2 * teksel, 'bias ≤ 2 teksele świata');
  assert.ok(sc.slonce.shadow.normalBias >= teksel && sc.slonce.shadow.normalBias < 1, `normalBias ${sc.slonce.shadow.normalBias}`);
  // zmiana słońca: nowy kierunek, mapa do odświeżenia, otoczenie obraca się uniformem
  sc.slonce.shadow.needsUpdate = false;
  assert.equal(sc.ustawSlonce(0, 60), true);
  assert.equal(sc.ustawSlonce(0, 60), false);
  assert.equal(sc.slonce.shadow.needsUpdate, true);
  assert.ok(Math.abs(sc.kierunek.x - 0.5) < 1e-9 && Math.abs(sc.kierunek.y) < 1e-9);
  assert.equal(sc.scena.environmentRotation.z, 0);
  sc.ustawSlonce(90, 34);
  assert.ok(Math.abs(sc.scena.environmentRotation.z - Math.PI / 2) < 1e-12);
  // wypełnienie po przeciwnej stronie osi X niż słońce, od strony kamery (południe), z góry
  sc.ustawSlonce(140, 34);
  assert.ok(sc.wypelnienie.position.x > 0 && sc.wypelnienie.position.y < 0 && sc.wypelnienie.position.z > -6);
  // cień włącz / wyłącz: intensywność, nie castShadow (klucz materiałów)
  sc.cien(false);
  assert.equal(sc.slonce.shadow.intensity, 0);
  assert.equal(sc.slonce.castShadow, true);
  sc.cien(true);
  assert.equal(sc.slonce.shadow.intensity, 1);
  // jasność słońca i sufit albedo trzymają biel pod progiem bloomu
  assert.equal(sc.slonce.intensity, NASTAWY_SCENY.slonceMoc);
  assert.equal(sc.wypelnienie.intensity, NASTAWY_SCENY.wypelnienieMoc);
  assert.deepEqual(sc.swiatlo.nieboZenit, NASTAWY_SCENY.nieboZenit);
  // nadpisania nastaw (strojenie na zrzutach: ?s_<nastawa>=…): liczby i tablice tej samej długości; reszta ignorowana
  const n = utworzScene({ nastawy: { slonceMoc: 2, nieboZenit: [0.3, 0.2, 0.1], slonceBarwa: [1, 2], wypelnienieMoc: NaN, obce: 5 } });
  assert.equal(n.slonce.intensity, 2);
  assert.deepEqual(n.swiatlo.nieboZenit, [0.3, 0.2, 0.1]);
  assert.deepEqual(n.swiatlo.slonceBarwa, NASTAWY_SCENY.slonceBarwa, 'tablica złej długości ignorowana');
  assert.equal(n.wypelnienie.intensity, NASTAWY_SCENY.wypelnienieMoc);
  assert.equal(n.swiatlo.obce, undefined);
  assert.deepEqual(NASTAWY_SCENY.nieboZenit, sc.swiatlo.nieboZenit, 'nadpisania nie ruszają tabeli startowej');
  // niebo świeci z góry: horyzont i spód ciemne (ściany odwrócone od słońca ~15–20% pokładu), barwy nie niebieskie
  assert.ok(NASTAWY_SCENY.nieboHoryzont[0] >= 0.5 && NASTAWY_SCENY.nieboHoryzont[1] > NASTAWY_SCENY.nieboHoryzont[0], 'jasna czasza zaczyna się nad horyzontem');
  assert.ok(NASTAWY_SCENY.nieboSpod[0] < 0.1 * NASTAWY_SCENY.nieboZenit[0] && NASTAWY_SCENY.nieboSpod[0] >= NASTAWY_SCENY.nieboSpod[2]);
});

test('statki3d/scena: tło kosmosu buduje się jako węzeł z piksela ekranu (kamera ortho), bez zegara i bez funkcji mx_*', () => {
  const sc = utworzScene();
  const m = new THREE.NodeMaterial();
  m.map = null; m.alphaMap = null; m.lights = false;
  m.colorNode = sc.scena.backgroundNode;
  const { fragment } = zbudujWGSL(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), m));
  assert.ok(fragment.length > 2000);
  assert.ok(!/NaN|undefined|Infinity/.test(fragment));
  assert.ok(!/mx_\w+/.test(fragment), 'szum własny');
  assert.ok(/fragCoord|screenCoordinate|builtinPosition|@builtin\(\s*position\s*\)/i.test(fragment), 'tło z pozycji piksela');
  assert.ok(!/time|frameId/i.test(fragment), 'tło bez zegara — dwa kolejne zrzuty są identyczne');
  for (const x of fragment.matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)) assert.ok(Number(x[1]) < Number(x[2]), `smoothstep(${x[1]}, ${x[2]}, …)`);
  assert.equal(sc.nastawy.dpr.value, 1);
  sc.ustawDpr(2);
  assert.equal(sc.nastawy.dpr.value, 2);
});

// Sklejenie z generatorem (pisany równolegle): wariant „zero” + wypiek AO → siatki bez napraw i bez uwag.
const zero = await import('../dema/statki-3d/warianty/zero/index.js').catch(() => null);
const modulAo = await import('../dema/statki-3d/gen/ao.js').catch(() => null);
test('statki3d/sklejenie: wariant „zero” + wypieczAO dają dane, które obraz przyjmuje bez napraw (kontrakt § 5)', { skip: !(zero && kontrakt) && 'brak wariantu zero albo kontraktu' }, () => {
  const dane = zero.zbudujOkret(kontrakt.normalizujSpec({}));
  if (modulAo?.wypieczAO) modulAo.wypieczAO(dane);
  const okret = new OkretObraz({ materialy: utworzMaterialy(MATERIALY), warstwy: WARSTWY });
  const st = okret.zbuduj(dane);
  assert.deepEqual(st.uwagi, [], 'bez uwag do danych');
  assert.deepEqual(st.naprawione, { normalne: 0, pozycje: 0, dane: 0, indeksy: 0 });
  // generator podaje układ płyty: cały pancerz ma ziarno wzoru, kopuły i metal — nie
  assert.ok(st.wierzcholkiZUkladem > 20000, `wierzchołki z układem płyty: ${st.wierzcholkiZUkladem}`);
  for (const s of okret.siatki) {
    const d2 = s.geometry.attributes.aDane2;
    let z = 0;
    for (let i = 0; i < d2.count; i += 3) if (d2.getW(i) >= 1) z++;
    if (s.name.startsWith('pancerz/')) assert.ok(z > 0.99 * Math.ceil(d2.count / 3), `${s.name}: układ płyty na całej siatce`);
    if (s.name === 'detal/pancerzCiemny' || s.name.startsWith('systemy/')) assert.equal(z, 0, `${s.name}: bez układu`);
  }
  assert.ok(st.trojkaty > 1000 && st.siatki >= 3 && st.siatki <= 64, `${st.trojkaty} trójkątów, ${st.siatki} siatek`);
  assert.equal(new Set(okret.siatki.map((s) => s.material)).size <= 3, true, 'najwyżej trzy materiały na okręt');
  // obrys z danych obejmuje wszystkie pozycje (kula cienia i głębia kamery liczą się z niego)
  const { min, max } = okret.bounds;
  for (const s of okret.siatki) {
    const a = s.geometry.attributes.position;
    for (let i = 0; i < a.count; i += 7) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
      assert.ok(x >= min[0] - 0.01 && x <= max[0] + 0.01 && y >= min[1] - 0.01 && y <= max[1] + 0.01 && z >= min[2] - 0.01 && z <= max[2] + 0.01, `${s.name}: wierzchołek poza bounds`);
    }
  }
  // rozbiór: część z nośnikiem jedzie z warstwą nośnika (żar dysz z silnikami), reszta ze swoją
  okret.ustawRozbior(1);
  okret.grupa.updateMatrixWorld(true);
  const swiatZ = (s) => s.matrixWorld.elements[14];
  const zar = okret.siatki.find((s) => s.name.startsWith('emisja/zar'));
  const okno = okret.siatki.find((s) => s.name.startsWith('emisja/okno'));
  const silnik = okret.siatki.find((s) => s.name.startsWith('systemy/'));
  const plyta = okret.siatki.find((s) => s.name.startsWith('pancerz/'));
  assert.ok(zar && okno && silnik && plyta, 'siatki żaru, okien, systemów i pancerza');
  assert.ok(Math.abs(swiatZ(zar) - swiatZ(silnik)) < 1e-6 && swiatZ(silnik) > 1, `żar z silnikami: ${swiatZ(zar)} / ${swiatZ(silnik)}`);
  assert.ok(Math.abs(swiatZ(okno) - swiatZ(plyta)) < 1e-6 && swiatZ(plyta) > swiatZ(silnik), 'okna z pancerzem');
  okret.ustawRozbior(0);
  okret.grupa.updateMatrixWorld(true);
  assert.ok(Math.abs(swiatZ(zar)) < 1e-9 && Math.abs(swiatZ(okno)) < 1e-9, 'rozbiór 0: wszystko na miejscu');
  // każda siatka buduje WGSL swojego rodzaju (ten sam układ atrybutów)
  const kody = new Map();
  for (const s of okret.siatki) {
    s.receiveShadow = false;      // porównanie kodu — bez węzła cienia (jak wyżej)
    const w = zbudujWGSL(s);
    assert.ok(!/NaN|undefined/.test(w.vertex + w.fragment), s.name);
    if (kody.has(s.material)) assert.equal(w.fragment, kody.get(s.material), `${s.name}: ten sam kod co inne siatki materiału`);
    kody.set(s.material, w.fragment);
  }
});

test('statki3d/materiały: pojemność buforów stanu (opcja `komorek`, tryb pary strony) — domyślnie limit jednego okrętu, większa nie zmienia kodu shadera', () => {
  const A = utworzMaterialy(MATERIALY), B = utworzMaterialy(MATERIALY, { komorek: 2 * KOMOREK_MAX });
  assert.equal(A.pojemnosc, KOMOREK_MAX, 'domyślnie jak dotąd');
  assert.equal(B.pojemnosc, 2 * KOMOREK_MAX);
  assert.equal(utworzMaterialy(MATERIALY, { komorek: 100 }).pojemnosc, KOMOREK_MAX, 'nie mniej niż limit jednego okrętu');
  for (const [M, K] of [[A, KOMOREK_MAX], [B, 2 * KOMOREK_MAX]]) {
    assert.equal(M.stanKomorek.tablica.length, K * WIERSZE * 4);
    assert.equal(M.stanKomorek.atrybut.count, K * WIERSZE);
    assert.equal(M.zlomKomorek.tablica.length, K * WIERSZE_ZLOMU * 4);
    assert.equal(M.stanRan.tablica.length, K * M.stanRan.wiersze * 4);
    assert.equal(M.plyty.lista.tablica.length, K);
    assert.equal(M.arkusze.lista.tablica, M.plyty.lista.tablica);
    // bufor złomu: „bez podpory” (−1) w każdej komórce całej pojemności
    for (const k of [0, 1, K >> 1, K - 1]) assert.equal(M.zlomKomorek.tablica[k * WIERSZE_ZLOMU * 4], -1, `komórka ${k}`);
  }
  // tablice storage w WGSL nie mają rozmiaru: ten sam kod wierzchołków i fragmentu przy obu pojemnościach
  const kody = [A, B].map((materialy) => {
    const okret = new OkretObraz({ materialy, warstwy: WARSTWY });
    okret.zbuduj(okretProbny());
    for (const s of okret.siatki) s.receiveShadow = false;
    return ['pancerz/pancerz', 'systemy/miedz', 'emisja/okno'].map((n) => { const w = zbudujWGSL(okret.siatki.find((s) => s.name === n)); return w.vertex + w.fragment; });
  });
  for (let i = 0; i < kody[0].length; i++) {
    assert.ok(kody[0][i].includes('s3dKomorki'), 'materiał czyta bufor stanu komórek');
    assert.equal(kody[1][i], kody[0][i], 'kod shadera niezależny od pojemności buforów');
  }
});
