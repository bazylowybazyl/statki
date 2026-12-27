// ŚWIATŁO TYLKO ZE ŹRÓDEŁ NA OKRĘTACH (F2, 2026-12-25): prawdziwy WGSL kadłuba, belek, maszyn i szyb liczony w Node (`helpers/pikselKadluba.mjs`).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, cameraWorldMatrix, float, normalViewGeometry, uniform, vec3, vec4 } from 'three/tsl';
import { luminancja, scenaKadluba } from './helpers/pikselKadluba.mjs';
import { MODEL_LIGHT_OWNER, OMNI } from '../src/3d/fx/lightGrid.js';
import { zastosujSwiatloKadluba, swiatloBelek, swiatloProste, ustawSwiatloWybuchu, SWIATLO_KADLUBA } from '../src/3d/okretySzkielet/swiatloKadluba.js';
import { cienCialUniforms as C } from '../src/3d/slonce/cienCial.js';
import { ZRODLA } from '../src/3d/swiatloZrodel.js';
import { ALBEDO_CIAL } from '../src/data/swiatloCial.js';

const stal = (barwa = 0x3c3f43, r = 0.5, m = 0.3) => zastosujSwiatloKadluba(new THREE.MeshStandardNodeMaterial({ color: barwa, roughness: r, metalness: m }), { maskaKrawedzi: float(0) });
const S = await scenaKadluba({ slonce: [0, 1, 0] });
const CIEMNA = [0, -0.15, 1], JASNA = [0, 1, 0.4], P = [0, 0, -900];       // burta odwrócona od Słońca i burta w pełnym Słońcu, obie widziane z kamery
const WYBUCH = [0, 0, -650, 900, 6, 4.3, 2.7];                               // trafienie rakiety 250 m przed burtą
const wCieniuPlanety = (wl) => {
  C.wlaczony.value = wl ? 1 : 0; C.slonce.value.set(0, 1e6, 0, 5e4);
  C.cialo[0].value.set(0, wl ? 1e5 : 0, 0, wl ? 4e4 : 0); C.zasieg[0].value.set(1e7, 2e7);
};
const wariant = (v) => { ZRODLA.nowe.value = v; };

test('bitwa w Słońcu: ciemna burta rozbłyskuje od wybuchu, w barwie źródła; dawne światło jej nie ruszało', () => {
  wariant(1); wCieniuPlanety(false);
  const kadlub = S.material(stal());
  S.swiatla([]); const bez = kadlub(P, CIEMNA);
  S.swiatla([WYBUCH]); const ze = kadlub(P, CIEMNA);
  assert.ok(luminancja(ze) > luminancja(bez) + 0.04 && luminancja(ze) > 4 * luminancja(bez), `${bez} → ${ze}`);
  assert.ok(ze[0] > 1.8 * ze[2], 'pomarańczowy wybuch świeci pomarańczowo');
  S.swiatla([[0, 0, -650, 900, 0.4, 3, 6]]); const zimne = kadlub(P, CIEMNA);
  assert.ok(zimne[2] > 1.8 * zimne[0], 'niebieski pocisk świeci niebiesko');
  // światło po drugiej stronie burty nie przechodzi przez blachę
  S.swiatla([[0, 0, -1300, 900, 6, 4.3, 2.7]]);
  assert.ok(luminancja(kadlub(P, CIEMNA)) < luminancja(bez) + 1e-4);
  wariant(0);
  S.swiatla([]); const d0 = kadlub(P, CIEMNA); S.swiatla([WYBUCH]);
  assert.deepEqual(kadlub(P, CIEMNA), d0, 'dawne: w Słońcu siatka świateł jest odcięta');
  wariant(1);
});

test('łuna Słońca w odbiciach słabnie po odwróceniu płyty, na oświetlonej stronie zachowuje moc', t => {
  const k = SWIATLO_KADLUBA.kierunek3D, poprzedni = k.value;
  t.after(() => { k.value = poprzedni; });
  wariant(1); wCieniuPlanety(false); S.swiatla([]);
  // Stała próbka otoczenia pozwala oddzielić wpływ orientacji od samej zawartości mapy.
  const mat = stal(0xdddddd, 0.4, 0.2);
  mat.envNode = vec3(0.1);
  const piksel = S.material(mat), odwrotna = [0, -1, 0.4];
  k.value = 0;
  const przod = luminancja(piksel(P, JASNA)), tyl = luminancja(piksel(P, odwrotna));
  k.value = 1;
  assert.ok(tyl > 0.01 && luminancja(piksel(P, odwrotna)) < 0.15 * tyl);
  assert.ok(Math.abs(luminancja(piksel(P, JASNA)) - przod) < 1e-5);
});

test('cień nadbudówki tłumi łunę nawet na płycie zwróconej do Słońca', async t => {
  const widac = uniform(0), k = SWIATLO_KADLUBA.kierunek3D, poprzedni = k.value;
  t.after(() => { k.value = poprzedni; });
  wariant(1); wCieniuPlanety(false);
  const T = await scenaKadluba({ probkaCienia: vec3(widac) });
  const mat = stal(0xdddddd, 0.4, 0.2);
  mat.envNode = vec3(0.1);
  const piksel = T.material(mat), jasnosc = () => luminancja(piksel(P, JASNA));
  k.value = 0;
  const dawnaLuna = jasnosc();
  k.value = 1;
  const cien = jasnosc();
  widac.value = 0.5;
  const polcien = jasnosc();
  widac.value = 1;
  const slonce = jasnosc();
  assert.ok(dawnaLuna > 0.01 && cien > 0 && cien < 0.15 * dawnaLuna, `${cien} / ${dawnaLuna}`);
  assert.ok(cien < polcien && polcien < slonce, `${cien} < ${polcien} < ${slonce}`);
});

test('prawdziwy kierunek Słońca: dzienna Ziemia oświetla odwrócony pancerz znacznie słabiej niż Słońce', (t) => {
  const kierunek = SWIATLO_KADLUBA.kierunek3D;
  const uniformy = [kierunek, ZRODLA.nowe, C.wlaczony, C.slonce, C.poswiata, C.poswiataBarwa];
  const zapas = uniformy.map(u => u.value.clone?.() ?? u.value);
  t.after(() => uniformy.forEach((u, i) => { if (u.value.copy) u.value.copy(zapas[i]); else u.value = zapas[i]; }));
  // Słońce z +Y, Ziemia w pełni z −Y, dwie jednakowe płyty widziane z +Z. Bez lamp i mapy otoczenia.
  wariant(1); S.swiatla([]); C.wlaczony.value = 0;
  C.slonce.value.set(0, 1e8, P[2], 5e4);
  C.poswiataBarwa.value.fromArray(ALBEDO_CIAL.earth).multiplyScalar(S.sun.intensity);
  const kadlub = S.material(stal(0xe8e6e0, 0.45, 0.1)), odwrotna = [0, -1, 0.4], R = 1e6;
  let poprzednia = Infinity;
  for (const d of [1.05, 1.3, 2, 7]) {
    C.poswiata.value.set(0, -d * R, P[2], R);
    kierunek.value = 0;
    const dawna = luminancja(kadlub(P, odwrotna));
    kierunek.value = 1;
    const jasna = luminancja(kadlub(P, JASNA)), odbita = luminancja(kadlub(P, odwrotna));
    assert.ok(jasna > 0.4 && odbita < 0.3 * jasna, `${d} R, w Słońcu ${jasna}, od Ziemi ${odbita}`);
    assert.ok(odbita > 0 && odbita < poprzednia, 'poświata słabnie z odległością');
    if (d === 1.05) assert.ok(dawna > jasna, 'w dawnym wariancie poświata nisko nad Ziemią przewyższa Słońce');
    if (d === 7) assert.ok(odbita > 0.8 * dawna, 'słaba poświata z daleka zostaje');
    poprzednia = odbita;
  }
  C.poswiata.value.set(0, 0, 0, 0);
  assert.ok(luminancja(kadlub(P, odwrotna)) < 1e-5, 'bez planety Słońce nie świeci przez pokład');
});

test('jasna burta nie robi się biała: biały pancerz w Słońcu pod salwą, bombą i trafieniem tuż przy poszyciu', () => {
  wariant(1); wCieniuPlanety(false);
  const bialy = S.material(stal(0xe8e6e0, 0.45, 0.1));
  S.swiatla([]); const bez = luminancja(bialy(P, JASNA));
  const salwa = Array.from({ length: 24 }, (_, i) => [40 * (i % 6) - 100, 200, -700 - 20 * Math.floor(i / 6), 1240, 6, 4.3, 2.7]);
  S.swiatla(salwa); const pod = bialy(P, JASNA);
  assert.ok(luminancja(pod) > bez + 0.02, 'wybuchy widać także w Słońcu');
  assert.ok(luminancja(pod) < 1, `24 trafienia naraz nie robią z białego pancerza lampy: ${pod}`);
  S.swiatla([[0, 30, -880, 1240, 6, 4.3, 2.7]]); assert.ok(luminancja(bialy(P, JASNA)) < 0.95, 'trafienie 36 m od punktu');
  const ciemny = S.material(stal());
  S.swiatla([[0, 0, -500, 3000, 90, 70, 50]]); assert.ok(luminancja(ciemny(P, CIEMNA)) < 0.9, 'bomba (moc 90) na ciemnym pancerzu');
});

test('sąsiednie płyty: trafienie tuż przy poszyciu oświetla burtę obok, nie tylko punkt pod sobą', () => {
  wariant(1); wCieniuPlanety(false);
  const kadlub = S.material(stal());
  S.swiatla([]); const bez = luminancja(kadlub(P, [0, 0, 1]));
  S.swiatla([[110, 0, -871, 960, 6, 4.3, 2.7]]);                               // środek kuli ognia 29 m nad poszyciem, 110 m w bok
  assert.ok(luminancja(kadlub(P, [0, 0, 1])) > bez + 0.01);
  // zawinięcie działa do 60 m: światło 25 m od płyty, lekko za jej płaszczyzną, a 90 m dalej w tym samym kierunku już nie
  const zawiniete = (d) => { S.swiatla([[d, 0, -900 - 0.12 * d, 960, 6, 4.3, 2.7]]); return luminancja(kadlub(P, [0, 0, 1])); };
  assert.ok(zawiniete(25) > bez + 0.005 && zawiniete(90) < bez + 1e-4, `${zawiniete(25)} / ${zawiniete(90)}`);
});

test('dołożenie światła nigdy nie przyciemnia płyty, także silnego, na płask i przez płaszczyznę płyty', () => {
  wariant(1); wCieniuPlanety(true);
  try {
    const bialy = S.material(stal(0xe8e6e0, 0.45, 0.1)), n = [0, 0, 1], slaby = [0, 0, -700, 960, 3, 2.2, 1.4];
    S.swiatla([slaby]); const bez = bialy(P, n);
    for (const moc of [1, 6, 30, 90]) for (let k = -10; k <= 60; k += 2) {     // kąt nad płaszczyzną płyty [stopnie]
      const a = k * Math.PI / 180; S.swiatla([slaby, [200 * Math.cos(a), 0, -900 + 200 * Math.sin(a), 960, moc, 0.72 * moc, 0.45 * moc]]);
      const ze = bialy(P, n); for (let q = 0; q < 3; q++) assert.ok(ze[q] > bez[q] - 1e-4, `moc ${moc}, ${k} stopni: ${bez} → ${ze}`);
    }
  } finally { wCieniuPlanety(false); }
});

test('salwa nie robi z białego pancerza lampy: rozproszone i połysk razem pod progiem bloomu, a kilka płyt dalej jest wyraźnie ciemniej', () => {
  wariant(1); wCieniuPlanety(true);
  try {
    const bialy = S.material(stal(0xe8e6e0, 0.45, 0.1)), jasnosc = (ile, d) => { S.swiatla(Array.from({ length: ile }, (_, i) => [12 * (i % 6) - 30, 12 * Math.floor(i / 6), -900 + d, 960, 6.5, 4.7, 2.9])); return Math.max(...bialy(P, [0, 0, 1])); };
    for (const ile of [1, 8, 24]) assert.ok(jasnosc(ile, 150) < 0.9 && jasnosc(ile, 150) > 0.4, `${ile} trafień: ${jasnosc(ile, 150)}`);
    assert.ok(jasnosc(1, 450) < 0.4 * jasnosc(1, 150) && jasnosc(3, 600) < 0.4 * jasnosc(3, 150), `${[150, 300, 450, 600].map((d) => jasnosc(3, d).toFixed(2))}`);
    // skośna ściana obok: jedno światło jej nie wyrównuje z tą, która patrzy wprost
    S.swiatla([[0, 0, -750, 960, 6.5, 4.7, 2.9]]); assert.ok(luminancja(bialy(P, [0, 0.9, 0.436])) < 0.62 * luminancja(bialy(P, [0, 0, 1])));
  } finally { wCieniuPlanety(false); }
});

test('cień planety bez źródeł: czarno; z lampą własną jasno; połysk pośredni i poświata zgaszone', () => {
  wariant(1); wCieniuPlanety(true);
  C.poswiata.value.set(0, 1e5, 0, 4e4); C.poswiataBarwa.value.set(0.2, 0.3, 0.5);
  try {
    const kadlub = S.material(stal());
    S.swiatla([]);
    for (const n of [CIEMNA, JASNA, [1, 0, 1], [0, 0, 1]]) assert.ok(Math.max(...kadlub(P, n)) < 1e-4, `${kadlub(P, n)}`);
    const lampa = (moc) => [0, 0, -880, 60, 14 * moc, 11 * moc, 7 * moc, 0.4, 0, 0, -1, OMNI, 0, 0, 0, MODEL_LIGHT_OWNER];
    S.swiatla([lampa(1)]); const jedna = luminancja(kadlub(P, [0, 0, 1]));
    assert.ok(jedna > 0.1, 'lampa pokładowa 20 m nad płytą');
    S.swiatla([lampa(2)]); assert.ok(Math.abs(luminancja(kadlub(P, [0, 0, 1])) - 2 * jedna) < 1e-3 * jedna, 'moc lamp własnych bez ściskania (decyzja użytkownika)');
  } finally { wCieniuPlanety(false); C.poswiata.value.set(0, 0, 0, 0); C.poswiataBarwa.value.set(0, 0, 0); }
});

test('wybuch reaktora świeci na kadłub raz: jego światło w siatce jest pominięte, inne obok zostaje', () => {
  wariant(1); wCieniuPlanety(false);
  const kadlub = S.material(stal()), kamera = { matrixWorld: new THREE.Matrix4() }, R = [300, 100, -500];
  ustawSwiatloWybuchu(new Float64Array([...R, 9000, 20, 14, 8, 400]), 1, kamera);
  try {
    S.swiatla([]); const wprost = kadlub(P, CIEMNA);
    S.swiatla([[...R, 9000, 120, 84, 48]]); const zSiatka = kadlub(P, CIEMNA);
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(zSiatka[k] - wprost[k]) < 1e-5, `${wprost} / ${zSiatka}`);
    S.swiatla([[...R, 9000, 120, 84, 48], WYBUCH]);
    assert.ok(luminancja(kadlub(P, CIEMNA)) > luminancja(wprost) + 1e-3);
  } finally { ustawSwiatloWybuchu(null, 0, null); }
});

test('belki i maszyny (własny Lambert): błysk walki w Słońcu, czerń w cieniu planety, dawne bez zmian', () => {
  const N = () => cameraWorldMatrix.mul(vec4(normalViewGeometry, 0)).xyz;
  const material = (graf) => { const m = new THREE.MeshBasicNodeMaterial(); m.fragmentNode = Fn(graf)(); return S.material(m); };
  const belka = material(() => vec4(swiatloBelek(N(), S.grid).otoczenie.mul(0.2), 1)), maszyna = material(() => vec4(swiatloProste(N(), S.grid).reszta.mul(0.2), 1));
  wCieniuPlanety(false);
  for (const f of [belka, maszyna]) {
    wariant(1);
    S.swiatla([]); assert.ok(Math.max(...f(P, CIEMNA)) < 1e-6, 'bez źródeł nic');
    S.swiatla([WYBUCH]); assert.ok(luminancja(f(P, CIEMNA)) > 0.02);
    wCieniuPlanety(true); S.swiatla([]); assert.ok(Math.max(...f(P, CIEMNA)) < 1e-6); wCieniuPlanety(false);
  }
  wariant(0); S.swiatla([WYBUCH]);
  assert.ok(Math.abs(belka(P, CIEMNA)[0] - 0.2 * 0.35 * SWIATLO_KADLUBA.belkiOtoczenie.value) < 1e-6, 'dawne: samo stałe otoczenie');
  wariant(1);
});

// ── ŹRÓDŁA ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const { Core3D } = await import('../src/3d/core3d.js');
const { TrafieniaRakiet, SWIATLO_TRAFIENIA, mocTrafienia } = await import('../src/gra/walka/trafieniaRakiet.js');

test('wybuch rakiety świeci: narasta, gaśnie do zera, na prawdziwej wysokości; salwa w jedno miejsce to jedno mocniejsze światło', () => {
  const m = (t) => mocTrafienia(t);
  assert.ok(m(0) === 0 && m(0.02) > 0 && m(0.02) < m(SWIATLO_TRAFIENIA.narasta) && m(0.2) < m(0.06) / 3 && m(0.5) < 0.4 && m(SWIATLO_TRAFIENIA.zycie) === 0);
  assert.ok(Math.abs(m(SWIATLO_TRAFIENIA.narasta) - 7.2) < 0.1, 'szczyt = błysk 6 + żar 1,2 (`BLAST_LIGHT`)');
  const bezObrazu = { kleb() {}, swiatlo() {} }, T = new TrafieniaRakiet(), traf = (x, z, czas) => T.dodaj(bezObrazu, [x, 0, z, 0, 0, 1, 40, 0, 0], 0, czas, false);
  const klatka = (czas) => { const L = []; T.rysuj(bezObrazu, czas, (...s) => L.push(s)); return L; };
  traf(0, 500, 0);
  const [s] = klatka(0.05);
  assert.ok(Math.abs(s[0] - 2) < 1e-9, 'jedzie z trafionym okrętem');
  assert.ok(s[2] > 515 && s[2] < 545, 'nad poszyciem, w środku kuli ognia');
  assert.ok(s[7] > 750 && s[7] < 1200, 'zasięg: część burty, nie cały okręt');
  for (let i = 0; i < 20; i++) traf(10 * i, 500, 0.01 + i * 1e-3);
  const salwa = klatka(0.06);
  assert.equal(salwa.length, 1); assert.ok(salwa[0][6] > 2.5 * s[6] && salwa[0][6] < 3.5 * s[6]);
  for (let i = 0; i < 60; i++) traf(1000 * i, 500, 0.07);
  assert.ok(klatka(0.1).length <= SWIATLO_TRAFIENIA.najwiecej);
  assert.equal(klatka(2).length, 0);
  // trafienia poza kadrem (światło odrzucone) nie zajmują miejsc trafieniom przy burcie gracza
  const Q = new TrafieniaRakiet(); for (let i = 0; i < 60; i++) Q.dodaj(bezObrazu, [3000 * i, 0, 0, 0, 0, 1, 0, 0, 0], 0, 0, false);
  let przyjete = 0; Q.rysuj(bezObrazu, 0.05, (x) => (x < 3000 * 10 - 1 ? (przyjete++, true) : false)); assert.equal(przyjete, 10);
});

test('rakiety w locie i trafienia dokładają światło do siatki gry; przy „dawne” nie; pula się nie przepełnia', async (t0) => {
  const { ObrazRakiet, OBRAZ_RAKIET } = await import('../src/gra/walka/smugiRakiet.js'), { ID_BRONI } = await import('../src/okrety-szkielet/walka/walka.js'), { RODZAJ } = await import('../src/okrety-szkielet/walka/bronie.js');
  const X = 6e6, Y = -6e6, n = 80, t = (v) => new Array(n).fill(v), cam = { cel: [X, Y, 0], position: { x: X, y: Y, z: 5000 }, przod: [0, 0, -1], prawo: [1, 0, 0], gora: [0, 1, 0] };
  const ctx = { u: { X, Y }, okr3d: { grupa: new THREE.Group() }, fiz: { walka: { n, serial: t(0).map((_, i) => i + 1), bron: t(ID_BRONI.indexOf('missile_rack')), rodzaj: t(RODZAJ.RAKIETA),
    px: t(0).map((_, i) => 10 * i), py: t(50), pz: t(700), vx: t(1300), vy: t(0), vz: t(0), wiek: t(1) } } };
  const { FxLights } = await import('../src/3d/fx/fxLights.js'), L = new FxLights(), fx = Core3D.fx, r = new ObrazRakiet(ctx);
  Core3D.fx = { lights: L }; t0.after(() => { Core3D.fx = fx; wariant(1); }); wariant(1);
  r.przedRenderem(0, 0, cam);
  assert.equal(L.points, OBRAZ_RAKIET.swiatlo.najwiecej);
  assert.equal(r.stat.swiatla, OBRAZ_RAKIET.swiatlo.najwiecej);
  assert.ok(Math.abs(L.pxy[1] + (Y + 50)) < 1 && Math.abs(L.pxy[0] - X) < 60, 'układ gry: y odwrócone');
  assert.ok(Math.abs(L.pdata[0] - 700) < 1 && L.pdata[1] > 3 * L.pdata[3], 'wysokość lotu, barwa płomienia');
  // trafienie salwy dokłada swoje światło obok płomieni i znika przy „dawne”
  r.trafienia.dodaj(r.efekty, [100, 0, 700, 0, 0, 1, 0, 0, 0], 0, 0.02, false);
  L.points = 0; r.przedRenderem(0.07, 0, cam); assert.equal(L.points, OBRAZ_RAKIET.swiatlo.najwiecej + 1);
  // rakiety poza kadrem nie zajmują miejsc tym, które widać: ostatnie dwadzieścia świeci, choć osiemdziesiąt jest przed nimi na liście
  L.setView(X + 595, -Y - 1000, X + 2000, -Y + 1000); L.points = 0; r.przedRenderem(0.075, 0, cam); assert.ok(L.points >= 10 && r.stat.swiatla === L.points, `${L.points}`); L.clearView();
  L.points = 0; wariant(0); r.przedRenderem(0.1, 0, cam);
  assert.equal(L.points, 0);
});

test('lampy własne i silniki: pod dachem ringu lampy się palą, w półcieniu płynnie, silnik świeci za rufą w barwie strugi', async () => {
  const W = await import('../src/3d/okretySzkielet/swiatlaWlasne.js'), { POZA_FLOAT, LOT_FLOAT } = await import('../src/okrety-szkielet/plyty/plyty.js'), { STAN_CIENIA } = await import('../src/3d/slonce/cienCial.js');
  const { LightGrid } = await import('../src/3d/fx/lightGrid.js'), { ZasilanieObrazu } = await import('../src/3d/okretySzkielet/zasilanie.js');
  STAN_CIENIA.aktywny = STAN_CIENIA.wlaczony = true; STAN_CIENIA.slonce = { x: 0, y: 0, z: 0, R: 200000 }; STAN_CIENIA.nWszystkich = 1;
  STAN_CIENIA.wszystkie[0] = { x: 1e6, y: 0, z: 0, R: 40000, atm: 0, tint: [1, 1, 1] };
  const okret = (x, y) => {
    const poza = new Float32Array(2 * POZA_FLOAT), M = new THREE.Matrix4().makeTranslation(x, y, 0), Z = new ZasilanieObrazu({ klucz: 'test', obrys: { x0: -600, x1: 600 } });
    for (let o = 0; o < 2; o++) for (const k of [0, 5, 10]) poza[o * POZA_FLOAT + k] = 1;
    Z.ustaw({}, 1);
    return { okret: { stan: { stan: new Uint8Array(2) } }, d: { obrys: { x0: -600, x1: 600 } }, rama: { pos: [0, 0, 0] },
      dysze: { ciag: 1, paletaMain: { body: [0.8, 0.3, 1.8] }, glowne: [{ plyta: 0, r: 30, p: [-600, 100, 0], d: [-1, 0, 0] }, { plyta: 1, r: 30, p: [-600, -100, 0], d: [-1, 0, 0] }] },
      partie: { lampy: [{ obj: 0, nazwa: 'lampaBiala', x: 0, y: 0, z: 2, nx: 0, ny: 0, nz: 1, rozm: 5, kol: [9, 8, 7], rodzaj: 'lampa' }], poza, lot: new Float32Array(2 * LOT_FLOAT), zasilanie: Z, grupa: { visible: true, parent: { matrixWorld: M }, matrixWorld: M } } };
  };
  const g = okret(1.1e6, 0), slonce = okret(-1e6, 0), swiat = { obrazy: [slonce, g], obrazGracza: () => g }, grid = new LightGrid(), ctx = { grid, origin: { x: 1.1e6, y: 0 } };
  const klatka = () => { grid.begin(1.1e6, 0); W.krokSwiatel(swiat, ctx); W.krokSilnikow(swiat, ctx); return W.statSwiatelWlasnych; };
  wariant(1);
  let s = klatka();
  assert.deepEqual([s.okrety, s.lampy, s.silniki], [1, 1, 2]);
  assert.equal(g.jasnoscLamp, 1);
  // silnik gracza: pierwszy po lampie, środek dwóch wylotów, za rufą, fiolet strugi
  const o = 16, G = grid.lights;
  assert.ok(G[o] < -650 && G[o] > -760 && Math.abs(G[o + 1]) < 1e-3 && G[o + 6] > 2 * G[o + 4] && G[o + 3] === 360, [...G.slice(o, o + 8)].join());
  g.okret.stan.stan[1] = 1; klatka(); assert.ok(Math.abs(grid.lights[o + 1] - 100) < 1e-3, 'urwany silnik gaśnie, świeci drugi'); g.okret.stan.stan[1] = 0;
  g.dysze.ciag = 0; assert.equal(klatka().silniki, 1, 'silnik bez ciągu nie świeci'); g.dysze.ciag = 1;
  // brzeg cienia planety: jasność lamp przechodzi płynnie do zera na progu, bez skoku
  const jasnosci = []; for (let y = 0; y < 90000; y += 500) { g.partie.grupa.parent.matrixWorld.setPosition(1.1e6, y, 0); g.jasnoscLamp = 0; klatka(); jasnosci.push(g.jasnoscLamp); }
  assert.ok(jasnosci.some((v) => v > 0.05 && v < 0.95) && jasnosci.at(-1) === 0);
  for (let i = 1; i < jasnosci.length; i++) assert.ok(Math.abs(jasnosci[i] - jasnosci[i - 1]) < 0.2, `skok przy ${i * 500}`);
  wariant(0); assert.equal(klatka().silniki, 0); wariant(1);
  // F2 „Cień planet: wyłączony”: planeta nie zasłania, ale cień brył ringu dalej zapala lampy
  STAN_CIENIA.wlaczony = false; g.partie.grupa.parent.matrixWorld.setPosition(1.1e6, 0, 0); assert.equal(klatka().okrety, 0, 'bez cienia planet i bez ringu lampy zgaszone');
  STAN_CIENIA.wlaczony = true; assert.equal(klatka().okrety, 1);
});

test('okręt w bramie ringu zapala lampy: cień brył na procesorze (`cienRinguCpu`)', async () => {
  const [{ cienPortu21, cienRinguCpu }, { ukladStoczni }, { zbudujDuzyUklad }, { wejscieStoczni }, { lukBramy21, najblizszaBrama21 }] = await Promise.all([import('../src/3d/ringStocznia/cienPortu21.js'), import('../src/game/ringStocznia/ukladStoczni.js'),
    import('../src/gra/duzyUklad.js'), import('../src/gra/stocznia/stanStoczni.js'), import('../src/game/ringStocznia/bramy21.js')]);
  const uk = ukladStoczni(wejscieStoczni(zbudujDuzyUklad(0), [], 'C')), o = uk.droga.orbita, c = uk.srodekRingu, K = cienPortu21({ uklad: uk });
  const miejsce = (luk, bok, z) => { const a = o.kat - luk / o.r, r = o.r + bok; return [c.x + r * Math.cos(a), c.y + r * Math.sin(a), z]; }, luk = lukBramy21(o, najblizszaBrama21(o, 0));
  try {
    K.ustawOko({ x: c.x, y: c.y, z: 0 }, [0, 0, -1], 1000, { x: 0, y: 0.1, z: 1 }, 1e-3, false);
    wariant(1);
    assert.ok(cienRinguCpu(...miejsce(luk, 3500, 0)) < 0.05, 'pod dachem bramy');
    assert.ok(cienRinguCpu(...miejsce(luk, 3500, 3000)) > 0.95, 'nad dachem');
    assert.ok(cienRinguCpu(...miejsce(luk, 25000, 0)) > 0.95, 'przed bramą, w kosmosie');
    // okręt obok bramy, na zewnątrz ściany: przy Słońcu wzdłuż ringu ściana rzuca na niego cień, z drugiej strony nie
    const a = o.kat - luk / o.r, wzdluz = (z) => ({ x: z * Math.sin(a), y: -z * Math.cos(a), z: 0.6 });
    for (const strona of [1, -1]) {
      K.ustawOko({ x: c.x, y: c.y, z: 0 }, [0, 0, -1], 1000, wzdluz(-0.8 * strona), 1e-3, false);
      assert.ok(cienRinguCpu(...miejsce(luk + strona * 2900, 3500, 0)) < 0.05 && cienRinguCpu(...miejsce(luk - strona * 2900, 3500, 0)) > 0.95, `ściana bramy, strona ${strona}`);
    }
    // lampy gracza zapala sam cień ringu, przy wyłączonym cieniu planet
    const W = await import('../src/3d/okretySzkielet/swiatlaWlasne.js'), { STAN_CIENIA } = await import('../src/3d/slonce/cienCial.js'), { LightGrid } = await import('../src/3d/fx/lightGrid.js'), wl = STAN_CIENIA.wlaczony, [gx, gy] = miejsce(luk, 3500, 0), grid = new LightGrid(), M = new THREE.Matrix4().makeTranslation(gx, gy, 0);
    const { POZA_FLOAT } = await import('../src/okrety-szkielet/plyty/plyty.js'), poza = new Float32Array(POZA_FLOAT); for (const k of [0, 5, 10]) poza[k] = 1;
    const ob = { okret: {}, d: { obrys: { x0: -600, x1: 600 } }, rama: { pos: [0, 0, 0] }, partie: { lampy: [{ obj: 0, x: 0, y: 0, z: 2, nx: 0, ny: 0, nz: 1, rozm: 5, kol: [9, 8, 7], rodzaj: 'lampa' }], poza, grupa: { parent: { matrixWorld: M }, matrixWorld: M } } };
    K.ustawOko({ x: c.x, y: c.y, z: 0 }, [0, 0, -1], 1000, { x: 0, y: 0.1, z: 1 }, 1e-3, false);
    try { STAN_CIENIA.wlaczony = false; grid.begin(gx, gy); W.krokSwiatel({ obrazy: [ob], obrazGracza: () => ob }, { grid, origin: { x: gx, y: gy } }); assert.equal(W.statSwiatelWlasnych.lampy, 1, 'lampy pod dachem bramy przy F2 „Cień planet: wyłączony”'); } finally { STAN_CIENIA.wlaczony = wl; }
    wariant(0); assert.equal(cienRinguCpu(...miejsce(luk, 3500, 0)), 1, 'dawne światło cienia ringu nie zna');
  } finally { wariant(1); K.dispose(); }
});

test('dach ringu gasi Słońce i odbicia nieba na kadłubie, lampy i wybuchy pod nim świecą; bez ringu i przy „dawne” pełne Słońce', async (t) => {
  const { KASKADY_RINGU: K } = await import('../src/3d/ringStocznia/cienPortu21.js'), Q = K.poziomy[1];
  let dach = true;
  // jedno miejsce mapy: powierzchnia nad okrętem (.9 zakresu) albo pod nim (.1), okręt w połowie
  const mapa = (w, G) => { w.load = () => { const kod = Math.round((dach ? 0.9 : 0.1) * 65535); G[0] = Math.floor(kod / 256) / 255; G[1] = (kod % 256) / 255; G[2] = dach ? 0 : 1; G[3] = 0; }; return w; };
  const T = await scenaKadluba({ slonce: [0, 1, 0], tekstury: (tx, G) => (tx.name.startsWith('ringCien') ? mapa({}, G) : null) }), kadlub = T.material(stal(0x808488));
  const zapas = [Q.A, Q.B, Q.C, Q.D].map((u) => u.value.clone()), Z = Q.Z.value;
  t.after(() => { [Q.A, Q.B, Q.C, Q.D].forEach((u, i) => u.value.copy(zapas[i])); Q.Z.value = Z; K.U.jest.value = 0; C.poswiata.value.set(0, 0, 0, 0); C.poswiataBarwa.value.set(0, 0, 0); wariant(1); });
  wariant(1); wCieniuPlanety(false); T.swiatla([]);
  const wSloncu = kadlub(P, JASNA);
  Q.A.value.set(0, 0, 0, 700.5); Q.B.value.set(0, 0, 0, 700.5); Q.C.value.set(0, 0, 0, 0.5); Q.D.value.set(700.5, 700.5, 1, 0); Q.Z.value = 1000; K.U.jest.value = 1; K.U.L.value.set(0, 1, 0);
  const pod = kadlub(P, JASNA);
  assert.ok(luminancja(wSloncu) > 0.1 && Math.max(...pod) < 1e-4, `${wSloncu} → ${pod}`);
  T.swiatla([WYBUCH]); assert.ok(luminancja(kadlub(P, CIEMNA)) > 0.1, 'wybuch pod dachem'); T.swiatla([]);
  // poświata planety: głęboko pod dachem zostaje jej tylko resztka
  C.poswiata.value.set(0, 0, 5e6, 4e6); C.poswiataBarwa.value.set(0.3, 0.4, 0.6); C.slonce.value.set(0, 0, -1e8, 5e4);
  const planetaPod = luminancja(kadlub(P, [0, 0, 1])); dach = false;
  const planetaObok = luminancja(kadlub(P, [0, 0, 1]));
  assert.ok(planetaPod < 0.3 * planetaObok && planetaObok > 0.01, `${planetaPod} / ${planetaObok}`);
  C.poswiata.value.set(0, 0, 0, 0); C.slonce.value.set(0, 1e6, 0, 5e4);
  assert.ok(Math.abs(luminancja(kadlub(P, JASNA)) - luminancja(wSloncu)) < 1e-4, 'nad dachem pełne Słońce');
  dach = true; wariant(0); assert.ok(luminancja(kadlub(P, JASNA)) >= luminancja(wSloncu) - 1e-4, 'dawne światło dachu nie zna');
  wariant(1); assert.ok(Math.max(...kadlub(P, JASNA)) < 1e-4, 'nowe → dawne → nowe na tym samym materiale');
  // pokruszona szyba okrętu nie świeci sama z siebie (zostaje odbicie gwiazd × `umbra`), w Słońcu jest biała, a przy „dawne” wraca stała
  const { materialSzkla } = await import('../src/3d/szklo/szkloTSL.js'), szyba = T.material(materialSzkla({ L: vec3(0, 1, 0), odcien: [0.5, 0.6, 0.6], pekniecie: () => vec4(1, 1, 0, 0) })), j = () => luminancja(szyba(P, JASNA));
  const podDachem = j(); dach = false; const wPelnym = j(); assert.ok(podDachem < 0.012 && wPelnym > 0.1 && podDachem < 0.05 * wPelnym, `${podDachem} / ${wPelnym}`);
  wCieniuPlanety(true); const wCieniu = j(); wariant(0); assert.ok(wCieniu < 0.012 && j() > wCieniu + 0.01, `${wCieniu} / ${j()}`); wariant(1); wCieniuPlanety(false);
});
