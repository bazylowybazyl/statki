// NOWA GRA — MAPA UKŁADU (`src/gra/mapa/`): miejsca ciał i celów zgodne z napędem, lot kamery i rzut, rozstaw brył z głębią, kadr podróży,
// okręty świata, akcja M i WGSL sceny (w Node, bez karty).
// node --test tests/mapaGry.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { atrapaGpu } from './helpers/atrapaGpu.mjs';
import { zbudujDuzyUklad } from '../src/gra/duzyUklad.js';
import { miejsceStartu, zbudujUklad } from '../src/gra/mapaUkladu.js';
import { utworzUklad } from '../src/gra/uklad.js';
import { celePodrozy, kuleFizyki, pasFizyki } from '../src/gra/naped/kule.js';
import { modulNapedu } from '../src/gra/naped/modul.js';
import { AKCJE_MAPY } from '../src/gra/mapa/akcje.js';
import { CeleMapy, SladPodrozy, grupyOkretow, ksiezyceTekst, odlegloscTekst, postepPodrozy, przyCiele, zbudujMape } from '../src/gra/mapa/dane.js';
import { KameraMapy, drogaPrzebiegu, miejscePrzebiegu, nowyRzut, oddaleniePrzebiegu, przebieg } from '../src/gra/mapa/kamera.js';
import { Rozstaw, SKALY, rozrzucSkaly } from '../src/gra/mapa/rozstaw.js';
import { KadrPodrozy, graniceKolka, widokCalosci, widokCelu, widokMoj } from '../src/gra/mapa/widoki.js';
import { prng } from '../src/okrety-szkielet/stale.js';

const dl = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Mapa i okręt przy porcie startu; `swiat()` — cele z prawdziwego modułu napędu, tak jak dostaje je `modul.js`. */
function mapa(uklad) {
  const s = miejsceStartu(uklad, 2400), u = utworzUklad(s.x, -s.y), M = zbudujMape(uklad, u), cele = celePodrozy(uklad, u), start = cele.find((c) => c.id === 'start').punkt, pos = { x: start.x + 300, y: start.y - 1500, z: 0 };
  const naped = Object.assign(Object.create(modulNapedu), { ctx: { uklad, u, fiz: { gracz: { model: { bodies: [{ pos }] } } } }, kule: kuleFizyki(uklad, u), pas: pasFizyki(uklad, u), cele, wybor: 0 });
  return { uklad, u, M, ja: M.naMape(pos.x, pos.y, pos.z, [0, 0, 0]), C: new CeleMapy(M), swiat: () => naped.celeSwiata() };
}
const DUZY = mapa(zbudujDuzyUklad(20261213)), DAWNY = mapa(zbudujUklad(20261213, { orbity: 10 }));
const kamera = (W = 1920, H = 1080) => { const K = new KameraMapy(); K.okno(W, H); return K; };

test('ciała: miejsca w kilometrach od Słońca, księżyce od największego, skala dawnego układu', () => {
  const { M, uklad } = DUZY, e = uklad.planets.find((p) => p.id === 'earth');
  assert.ok(dl(M.poId.earth.p, [e.x / 1000, -e.y / 1000, 0]) < 1e-6, 'oś y w górę, kilometry');
  assert.equal(M.poId.luna.matka, 'earth'); assert.ok(!M.ciala.some((c) => c.ksiezyce.some((k) => k.id === 'luna')), 'Luna jest celem, nie księżycem z listy');
  assert.equal(M.poId.earth.ring, 6721); assert.equal(M.poId.earth.gryz, 0.16); assert.equal(M.poId.saturn.ksiezyce[0].nazwa, 'Tytan');
  assert.ok(M.poId.earth.laduje && !M.poId.jupiter.laduje, 'na olbrzymie nie ma gruntu');
  assert.deepEqual(M.poKolei.map((c) => c.id), ['mercury', 'venus', 'earth', 'luna', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
  assert.equal(ksiezyceTekst(M.poId.saturn.ksiezyce), 'Tytan, Rhea, Japet, Dione, Tethys i 2 inne');
  assert.ok(M.skala.ciala === 1 && Math.abs(M.skala.orbity - uklad.skalaOrbit / 600) < 1e-5, 'kadry są dobrane do orbit ×600, przy innych idą za ich skalą');
  const D = DAWNY.M; assert.ok(D.skala.ciala < 0.01 && D.skala.orbity < 0.02, 'dawny układ: małe ciała, krótkie orbity'); assert.ok(D.poId.saturn.pierscienie && !D.poId.saturn.osie, 'pierścienie są, obrót kuli z siatki gry');
});

test('cele: te same miejsca i odległości co w napędzie, opis, „na miejscu”, sąsiedzi na liście', () => {
  for (const U of [DUZY, DAWNY]) {
    const L = U.C.odswiez(U.swiat(), U.ja, null), P = U.C.poId;
    for (const id of ['earth', 'mars', 'saturn']) assert.ok(dl(P[id].p, U.M.poId[id].p) < 1e-3, `${id}: cel leży w środku ciała`);
    assert.ok(U.C.naMiejscu(P.start) && !U.C.naMiejscu(P.mars), 'okręt stoi przy porcie startu'); assert.equal(P.start.dom?.id, 'earth'); assert.ok(L.every((c) => c.opis && c.tekst), 'każdy cel ma opis i odległość');
    assert.equal(U.C.obok(L[0].id, -1), L.at(-1).id); assert.equal(U.C.obok(L.at(-1).id, 1), L[0].id);
    assert.equal(przyCiele(U.M, U.ja)?.id, 'earth'); assert.equal(przyCiele(U.M, [1e4 * U.M.skala.orbity, 9e4 * U.M.skala.orbity, 0]), null);
  }
  assert.equal(DUZY.C.poId.start.opis, 'Dok, naprawa, uzbrojenie, paliwo'); assert.match(DUZY.C.poId.mars.opis, /, można wylądować$/); assert.equal(DAWNY.C.poId.start.opis, 'Miejsce startu');
  assert.equal(odlegloscTekst(1401554000, 'saturn').includes('.'), false, 'przecinek w liczbie'); assert.match(odlegloscTekst(251e6, 'mars'), / tys\. km$/);
  // w pasie odległość napędu to 0, a mapa pokazuje drogę do pola; w podróży do pasa trzyma się pola wybranego na starcie
  const w = DUZY.swiat(), pas = w.find((c) => c.rodzaj === 'pas'), pole = { id: 'pas', x: pas.x + 5e6, y: pas.y, z: 0 }; pas.odleglosc = 0; DUZY.C.odswiez(w, DUZY.ja, { cel: pole });
  assert.ok(dl(DUZY.C.poId.pas.p, DUZY.M.naMape(pole.x, pole.y, 0, [0, 0, 0])) < 1e-6); assert.ok(DUZY.C.poId.pas.m > 1e8 * DUZY.M.skala.orbity); DUZY.C.odswiez(DUZY.swiat(), DUZY.ja, null);
});

test('podróż: postęp z trasy, ślad z punktów przelotu, nowa podróż zaczyna od nowa', () => {
  const P = { trasa: [{ x: 1000, y: 0, z: 0 }, { x: 1000, y: 2000 }], i: 0, n: 2, t: 0, dystans: 3000 }, o = { zostalo: 0, u: 0 };
  postepPodrozy(P, 0, 0, 0, o); assert.deepEqual(o, { zostalo: 3000, u: 0 }); P.i = 1; postepPodrozy(P, 1000, 500, 0, o); assert.deepEqual(o, { zostalo: 1500, u: 0.5 });
  P.i = 2; postepPodrozy(P, 1000, 2000, 0, o); assert.equal(o.u, 1, 'za ostatnim punktem trasy');
  const S = new SladPodrozy(); P.i = 0; P.t = 0; S.krok(P, [0, 0, 0]); P.t = 1; S.krok(P, [5, 0, 0]); P.i = 1; S.krok(P, [9, 0, 0]); assert.deepEqual(S.punkty, [[0, 0, 0], [9, 0, 0]]);
  S.krok(null, [20, 0, 0]); assert.equal(S.punkty.length, 2, 'po podróży ślad zostaje'); P.t = 0; S.krok(P, [20, 0, 0]); assert.deepEqual(S.punkty, [[20, 0, 0]]);
});

test('okręty świata: grupy stron, bez wraków, daleki okręt osobno', () => {
  const { M, uklad } = DUZY, e = uklad.planets.find((p) => p.id === 'earth'), o = (strona, dx, w = {}) => ({ strona, nazwa: 'Bellator', x: e.x + dx, y: e.y, z: 0, dead: false, isWreck: false, ...w }), G = [];
  const n = grupyOkretow(M, [o('wrog', 0), o('wrog', 9e3), o('wrog', 5e6), o('sojusznik', 100), o('wrog', 0, { isWreck: true }), o('wrog', 0, { dead: true })], 400, G);
  assert.deepEqual(G.slice(0, n).map((g) => [g.strona, g.ile, g.nazwa]), [['wrog', 2, 'Wrogie okręty, 2'], ['wrog', 1, 'Bellator'], ['swoj', 1, 'Bellator']]);
  assert.equal(grupyOkretow(M, [], 400, G), 0);
});

test('lot kamery: kończy się w kadrze (także w ruszającym się), po drodze widać całą trasę', () => {
  const { M, C } = DUZY, K = kamera(), a = widokCelu(M, K, C.poId.earth), b = widokCelu(M, K, C.poId.neptune); K.ustaw(a); K.lec(b); let najdalej = 0, poprz = K.odl;
  for (let i = 0; i < 400 && K.lot; i++) { K.krok(0.016); najdalej = Math.max(najdalej, K.odl); assert.ok(K.odl / poprz < 2 && poprz / K.odl < 2, 'oddalenie bez skoku'); poprz = K.odl; }
  assert.ok(!K.lot && dl(K.cel, b.cel) < 1e-3 && Math.abs(K.odl - b.odl) < 1e-6, 'koniec w kadrze celu'); assert.ok(najdalej > 0.5 * dl(a.cel, b.cel), `najdalej ${najdalej}`);
  const c = widokCelu(M, K, C.poId.mars); K.lec(c, 1); for (let i = 0; i < 70; i++) { c.cel[0] += 100; K.krok(0.016); } assert.ok(dl(K.cel, c.cel) < 800, 'poza docelowa jechała');
  const P = przebieg(1e6, 3e4, 1e5); assert.equal(drogaPrzebiegu(P, 0), 0); assert.equal(drogaPrzebiegu(P, 1), 1); assert.ok(Math.abs(oddaleniePrzebiegu(P, 1) - 1e5) < 1e-6);
  for (const k of [0, 0.13, 0.5, 0.91, 1]) assert.ok(Math.abs(miejscePrzebiegu(P, drogaPrzebiegu(P, k)) - k) < 1e-9, 'odwrotność drogi');
  // kółko i obrót dookoła portu przy ringu: oko nigdy nie wchodzi w planetę, a z zewnątrz podchodzi blisko
  K.ustaw(widokCelu(M, K, C.poId.mars)); K.kolko(-9000, ...graniceKolka(M, K)); for (let i = 0; i < 200; i++) K.krok(0.05, M.poId.mars); assert.ok(Math.abs(dl(K.oko, M.poId.mars.p) / M.poId.mars.R - 1.55) < 1e-3, 'przy planecie');
  K.ustaw(widokCelu(M, K, C.poId.start)); const e = M.poId.earth; poprz = null; for (let i = 0; i <= 720; i++) { K.az += Math.PI / 360; K.krok(0, e); const d = dl(K.oko, e.p); assert.ok(d > 1.0199 * e.R, `oko w planecie: ${d}`); assert.ok(poprz === null || Math.abs(d / poprz - 1) < 0.12, 'obrót bez skoku'); poprz = d; }
  K.ustaw(widokCelu(M, K, C.poId.start)); K.kolko(-9000, ...graniceKolka(M, K)); for (let i = 0; i < 200; i++) K.krok(0.05, e); assert.ok(Math.abs(K.dal - 700) < 1, 'przy porcie');
});

test('kadry: okręt po widocznej stronie planety, planety całego układu poza kartą, podróż od okrętu do planety', () => {
  for (const U of [DUZY, DAWNY]) for (const [W, H] of [[1920, 1080], [1366, 768], [5120, 1440]]) {
    U.C.odswiez(U.swiat(), U.ja, null); const { M, C, ja } = U, K = kamera(W, H), R = new Rozstaw(M), s = H / 1080, e = nowyRzut();
    K.ustaw(widokMoj(M, K, ja, C.poId.saturn)); K.krok(0); R.krok(K, s); K.rzut(...ja, e); assert.ok(!R.zaslania(e, 0.99), 'okręt widać'); assert.ok(e.x > 0 && e.x < W && e.y > 0 && e.y < H, 'okręt w oknie');
    const c = widokCalosci(M, K, s, 0); K.ustaw(c); K.krok(0); for (const p of M.ciala) { K.rzut(...p.p, e); assert.ok(e.x > 0 && e.x < W && e.y > 0 && e.y < H - 180 * s, `${p.id} w kadrze całego układu`); assert.ok(!(e.x > W - 600 * s && e.y > H - 330 * s), `${p.id} poza kartą`); }
    const b = widokCelu(M, K, C.poId.saturn, 0.8), F = new KadrPodrozy(), S = M.poId.saturn, koniec = [S.p[0] + 1.3 * S.R, S.p[1], 0]; F.zacznij('saturn', ja, b, 4.2 * M.poId.earth.R, 1, 0.2, koniec);
    let p = F.krok(0, ja); assert.ok(dl(p.cel, ja) < 1e-9 && Math.abs(p.odl / (4.2 * M.poId.earth.R) - 1) < 1e-9, 'na starcie środkiem jest okręt');
    const pol = ja.map((v, i) => (v + koniec[i]) / 2); p = F.krok(0.5, pol); assert.ok(p.odl > 0.3 * dl(ja, koniec), 'w połowie widać drogę'); p = F.krok(1, koniec); assert.ok(dl(p.cel, S.p) < 1e-6 && Math.abs(p.odl - b.odl) < 1e-6, 'na końcu środkiem jest planeta');
  }
});

test('rozstaw: kawałki głębi rozłączne i po kolei, bliskie rzeczy przed płaszczyzną bliską, 24 bity wystarczą', () => {
  // kadry są dobrane do orbit ×600 i do dawnego układu; przy ciaśniejszych Luna stoi tuż przy Ziemi, a planety gęsto jedna za drugą
  for (const U of DUZY.M.skala.orbity > 0.5 ? [DUZY, DAWNY] : [DAWNY]) {
    U.C.odswiez(U.swiat(), U.ja, null); const { M, C, ja } = U, K = kamera(), R = new Rozstaw(M); R.skaly.kule = rozrzucSkaly(prng(1977), M.skala.ciala); R.skaly.p = C.poId.pas.p.slice();
    const kadry = [...C.lista.map((c) => widokCelu(M, K, c)), widokCalosci(M, K, 1, 0), { cel: ja, odl: 900 * M.skala.ciala, az: 1, el: 0.1 }, { cel: M.poId.earth.p, odl: 1.55 * M.poId.earth.R, az: 2, el: 0 }];
    for (const w of kadry) for (const az of [0, 2.1, 4.4]) {
      K.ustaw({ ...w, az: w.az + az }); K.krok(0, przyCiele(M, K.cel)); R.krok(K, 1); let koniec = 0, i = 0;
      for (const c of R.lista) { if (!c.widac) continue; const a = c.k * (c.dal - c.zasieg), b = c.k * (c.dal + c.zasieg); assert.ok(i === 0 || c.dal <= c.zasieg || a >= koniec, 'następne ciało za poprzednim'); koniec = Math.max(koniec, b); i++; }
      assert.ok(R.far >= koniec && R.near > 0); const krok = (z) => z * z / (R.near * 2 ** 24);      // najmniejsza różnica głębokości w odległości z
      // samotna kula (bez powietrza, pierścieni i księżyców w kadrze) nie ma z czym się mieszać
      for (const c of M.ciala) if (c.widac && c.px > 30 && c.zasieg > 1.001 * c.rys) assert.ok(krok(c.k * c.dal) < 0.004 * c.k * c.rys, `${c.id}: głębia rozróżnia pierścień i kulę`);
      for (const c of M.ciala) if (c.widac) assert.ok(c.k * (c.dal - c.rys) > R.near, `${c.id} przed płaszczyzną bliską`);
    }
  }
  assert.equal(rozrzucSkaly(prng(1), 1).length, 4 * SKALY.ile * SKALY.ksztaltow);
});

test('akcja: M otwiera mapę, klawisz jest wolny w całym układzie', async () => {
  assert.deepEqual(AKCJE_MAPY.map((a) => [a.id, a.rodzaj, ...a.klawisze]), [['mapa.otworz', 'edge', 'KeyM']]);
  const { AKCJE_GRY } = await import('../src/gra/akcje.js'); if (AKCJE_GRY) assert.ok(!AKCJE_GRY.some((a) => a.id !== 'mapa.otworz' && a.klawisze?.includes('KeyM')));
});

test('scena: podpis leży na ciele (ten sam rzut co kamera sceny), jeden program na rodzaj, WGSL w limitach', async () => {
  const A = atrapaGpu(), THREE = await import('three/webgpu'), { ScenaMapy } = await import('../src/gra/mapa/scena.js');
  const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
  const { M, C } = DUZY, K = kamera(), R = new Rozstaw(M), t = new THREE.Texture(), Z = new ScenaMapy(M, R, (id) => (id === 'io' || M.poId[id] ? { dzien: t, noc: t, woda: null, chmury: t, obrot: null } : null)); Z.odswiez([0.02, 0.01, 0.02]); R.skaly.p = C.poId.pas.p;
  const v = new THREE.Vector3(), e = nowyRzut();
  for (const id of ['earth', 'saturn', 'pas']) {
    K.ustaw(widokCelu(M, K, C.poId[id])); K.krok(0); R.krok(K, 1); Z.klatka(K, 1); Z.scena.updateMatrixWorld(); Z.kamera.updateMatrixWorld();
    for (const { c, grupa } of Z.ciala) if (c.widac) { K.rzut(...c.p, e); if (!e.przed) continue; v.copy(grupa.position).project(Z.kamera); assert.ok(Math.abs((v.x + 1) * 960 - e.x) < 0.01 * Math.max(1, Math.abs(e.x) / 1000) && Math.abs((1 - v.y) * 540 - e.y) < 0.01 * Math.max(1, Math.abs(e.y) / 1000), `${id}: ${c.id} pod podpisem`); }
  }
  const programy = new Map(), zbuduj = (m) => { const b = renderer.backend.createNodeBuilder(m, renderer); b.material = m.material; b.scene = Z.scena; b.camera = Z.kamera; b.context.material = m.material; b.build(); return b; };
  Z.scena.traverse((o) => { if (o.material) { const rodzaj = o.name.replace(/^(mapa: (?:powietrze|pierścień|księżyc)) .*/, '$1').replace(/^mapa: (venus|mars|jupiter|saturn|uranus|neptune)$/, 'mapa: kula'); if (!programy.has(rodzaj)) programy.set(rodzaj, []); programy.get(rodzaj).push(o); } });
  assert.deepEqual([...programy.keys()].sort(), ['mapa: Słońce', 'mapa: blask Słońca', 'mapa: księżyc', 'mapa: kula', 'mapa: earth', 'mapa: mercury', 'mapa: luna', 'mapa: niebo', 'mapa: pas asteroid', 'mapa: pierścień', 'mapa: powietrze', 'mapa: ring Terra Novy', 'mapa: skały'].sort());
  for (const [rodzaj, L] of programy) {
    const b = zbuduj(L[0]), f = b.fragmentShader; assert.ok(b.vertexShader.length > 100 && f.length > 100, rodzaj);
    assert.ok((f.match(/var<uniform>/g) || []).length <= 12 && (f.match(/var \w+ : texture_2d/g) || []).length <= 16, `${rodzaj}: limity WebGPU`); assert.ok(L.every((m) => m.material.lights === false && m.material.fog === false), `${rodzaj}: bez świateł`);
    if (L.length > 1) assert.equal(zbuduj(L.at(-1)).fragmentShader, f, `${rodzaj}: ten sam program dla każdego ciała`);
    for (const [, a, c] of f.matchAll(/smoothstep\( (-?\d+\.\d+), (-?\d+\.\d+),/g)) assert.ok(+a < +c, `${rodzaj}: smoothstep(${a}, ${c}) z odwróconymi krawędziami`);
  }
  assert.equal(A.zle.length, 0, A.zle.join('\n'));
});

test('planety z reguł nie mają tekstury dnia: kula na mapie czyta ich kafle, a wybiera je kamera mapy tylko przy otwartej mapie', async () => {
  const A = atrapaGpu(), THREE = await import('three/webgpu'), { ScenaMapy } = await import('../src/gra/mapa/scena.js'), { kaflePlanety } = await import('../src/3d/planetaReguly/globZRegul.js');
  const renderer = new THREE.WebGPURenderer({ canvas: A.kanwa, device: A.device, context: A.kontekst }); await renderer.init();
  const REGULY = { mars: ['marsReguly', 'mars'], earth: ['earthReguly', 'ziemia'], mercury: ['mercuryReguly', 'merkury'], luna: ['lunaReguly', 'luna'] }, ciala = DUZY.M.ciala.map((c) => ({ ...c, mapy: c.id === 'mars' ? REGULY.mars[0] : c.mapy }));
  const M = { ...DUZY.M, ciala, poId: Object.fromEntries(ciala.map((c) => [c.id, c])) }, K = kamera(), R = new Rozstaw(M), Z = new ScenaMapy(M, R, () => ({ dzien: new THREE.Texture(), noc: null, woda: null, chmury: null, obrot: null })); Z.odswiez([0, 0, 0]); R.skaly.p = DUZY.C.poId.pas.p;
  const kadr = (id) => { K.ustaw(widokCelu(M, K, M.poId[id])); K.krok(0); R.krok(K, 1); Z.klatka(K, 1, 1080); Z.scena.updateMatrixWorld(); };
  for (const [id, [mapy, zestaw]] of Object.entries(REGULY)) {
    assert.equal(M.poId[id].mapy, mapy);
    const kafle = kaflePlanety(zestaw), S = Z.ciala.find((q) => q.c.id === id), b = renderer.backend.createNodeBuilder(S.kula, renderer); assert.equal(S.reguly.kafle, kafle); assert.equal(S.u.uWagi.value.x, 1, `${id}: światła nocy`);
    b.material = S.kula.material; b.scene = Z.scena; b.camera = Z.kamera; b.context.material = S.kula.material; b.build(); const f = b.fragmentShader;
    assert.ok(/drzewo|BRAK|65535u/.test(f), `${id}: brak odczytu drzewa kafli`); assert.ok((f.match(/var \w+ : texture_2d/g) || []).length <= 16 && (f.match(/var \w+ : sampler/g) || []).length <= 16, `${id}: limity`);
    const przed = kafle.kam.x; kadr(id); assert.equal(kafle.kam.x, przed, `${id}: zamknięta mapa nie rusza kafli gry`);
    Z.trzymajKafle(true); kadr(id); const k = kafle.kam, dal = S.c.dal / S.c.rys, w = Math.sqrt(k.x ** 2 + k.y ** 2 + k.z ** 2); assert.ok(Math.abs(w / dal - 1) < 1e-6, `${id}: oko ${w} zamiast ${dal} promieni`);
    // środek kuli leży w kadrze: kierunek patrzenia z powrotem przez środek mija go najwyżej o przesunięcie kadru (karta celu po prawej)
    assert.ok(-(k.x * k.fx + k.y * k.fy + k.z * k.fz) / w > 0.97, `${id}: kamera kafli patrzy obok planety`); Z.trzymajKafle(false); assert.equal(kafle.stan.ekran, false);
  }
  assert.equal(A.zle.length, 0, A.zle.join('\n'));
});
