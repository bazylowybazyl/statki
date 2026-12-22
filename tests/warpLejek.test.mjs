// Lejek kilwatera (demo `dema/warp-lejek.html`, decyzja użytkownika 2026-12-14 „Lejek ze śladem”): ślad toru (historia
// w Float64Array, próbkowanie po długości łuku, łuk wokół kuli), promień przekroju = klin wzoru (obrys z góry = tafla),
// WGSL materiału w Node (bez GPU) — ten sam wzór pola co tafla, test głębi, refrakcja w osiach ekranu.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { SladToru, LEJEK, LEJEK_KADLUB_PRZED, promienLejka, odleglosciPierscieni, kameraWLejku, dlugoscOdKopu } from '../src/3d/warp/kilwater/lejekSlad.js';
import { createLejekMeshes, geometriaLejka, UL } from '../src/3d/warp/kilwater/lejekTSL.js';

test('ślad: prosta — punkty za głową po drodze, przed dziobem kursem, za historią prostą wstecz', () => {
  const s = new SladToru(64);
  s.minKrok = 10;
  for (let x = 0; x <= 1000; x += 25) s.zapisz(1e6 + x, 5e6, 300, 1, 0, 0);   // duże liczby świata, wysokość 300
  const odl = new Float64Array([-50, 0, 100, 999, 1500]);
  const pos = new Float64Array(15), tan = new Float64Array(15);
  s.probkuj(odl, 5, pos, tan);
  const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
  assert.ok(near(pos[0], 50) && near(pos[1], 0) && near(pos[2], 0), 'przed dziobem — kursem');
  assert.ok(near(pos[3], 0) && near(pos[4], 0), 'zero — głowa');
  assert.ok(near(pos[6], -100), '100 za głową');
  assert.ok(near(pos[9], -999), 'w historii');
  assert.ok(near(pos[12], -1500), 'za historią — prosta wstecz');
  for (let i = 0; i < 5; i++) assert.ok(near(tan[i * 3], 1, 1e-9), 'styczna = kierunek ruchu');
  // wynik względem głowy: małe liczby (float32 w shaderze), wysokość względem głowy 0
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(pos[i * 3 + 2]) < 1e-9);
});

test('ślad: łuk wokół kuli — punkty leżą na łuku (zapas od kuli), styczne wzdłuż łuku', () => {
  const s = new SladToru(4096);
  s.minKrok = 50;
  const R = 45752, cx = 6365838, cy = -6990966;   // Ziemia nowej gry (scena: y = −y gry), promień omijania
  for (let a = -Math.PI; a <= -Math.PI / 2 + 1e-9; a += 0.002) {     // ćwierć łuku od zachodu na południe
    const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
    s.zapisz(x, y, 0, -Math.sin(a), Math.cos(a), 0);                 // kierunek ruchu = d/da (cos a, sin a)
  }
  const N = 40, odl = new Float64Array(N);
  odleglosciPierscieni(0, R * Math.PI / 2 * 0.95, N, odl);
  const pos = new Float64Array(N * 3), tan = new Float64Array(N * 3);
  s.probkuj(odl, N, pos, tan);
  for (let i = 0; i < N; i++) {
    const x = s.gx + pos[i * 3], y = s.gy + pos[i * 3 + 1];
    const d = Math.hypot(x - cx, y - cy);
    assert.ok(Math.abs(d - R) < R * 0.002, `pierścień ${i} na łuku (${d.toFixed(0)} vs ${R})`);
    // styczna prostopadła do promienia
    const rx = (x - cx) / d, ry = (y - cy) / d;
    assert.ok(Math.abs(rx * tan[i * 3] + ry * tan[i * 3 + 1]) < 0.05, `styczna ${i} wzdłuż łuku`);
  }
});

test('ślad: teleport czyści historię, droga rośnie z ruchem', () => {
  const s = new SladToru(32);
  s.minKrok = 1;
  s.zapisz(0, 0, 0, 1, 0, 0);
  s.zapisz(10, 0, 0, 1, 0, 0);
  assert.equal(s.drogaTeraz, 10);
  s.zapisz(1e7, 0, 0, 1, 0, 0);
  assert.equal(s.n, 1);
  assert.equal(s.drogaTeraz, 0);
});

test('promień lejka = ramię klina wzoru + zbocza, przez szerokość i ścieśnienie (obrys z góry = tafla)', () => {
  // szerokość 0,5 (uWideK 2): przy rufie (sW −2) ramię 1,28 uw → 0,64 j. wzoru, + zbocza
  const sB = 2.4 + 12.0, arm = 0.38 + sB * 0.202, sig = 0.42 + sB * 0.022;   // sW −12: za zanikiem łuku dziobowego
  assert.ok(Math.abs(promienLejka(-12, 2, 1) - (arm + LEJEK.zbocza * sig) / 2) < 1e-12);
  assert.ok(promienLejka(-200, 2, 1) > promienLejka(-20, 2, 1), 'rozszerza się do tyłu');
  // przy kadłubie łuk dziobowy wzoru szerszy od ramion klina: obejmuje go (jak tafla z góry)
  const sB0 = 2.4, klin0 = (0.38 + sB0 * 0.202 + LEJEK.zbocza * (0.42 + sB0 * 0.022)) / 2;
  assert.ok(promienLejka(0, 2, 1) > klin0 * 1.5, 'łuk dziobowy wokół kadłuba');
  assert.ok(promienLejka(3.75, 2, 1) < 0.7, 'czoło łuku przed dziobem — wąsko (sam klin)');
  assert.ok(Math.abs(promienLejka(-50, 2, 10) * 10 - promienLejka(-50, 2, 1)) < 1e-12, 'ścieśnienie smugi kopu i wyjścia');
  assert.ok(Math.abs(LEJEK_KADLUB_PRZED - 0.4625) < 1e-12, 'jak kilwaterGracza.js: HULL_AHEAD');
});

test('skala układu (orbity × n, prędkości × n): koniec „w miejscu kopu” w tej samej długości wzoru, teleport × n', () => {
  const k = 1980 / 5.035;
  assert.ok(Math.abs(dlugoscOdKopu(100000, 0, k, 1) - dlugoscOdKopu(1000000, 0, k, 10)) < 1e-9, '× 10 drogi przy × 10 skali — ten sam klin');
  assert.equal(dlugoscOdKopu(5, 10, k), 0, 'przed kopem — zero');
  const s = new SladToru(16);
  s.minKrok = 1;
  s.progTeleportu = 4e7;                                  // × 10
  s.zapisz(0, 0, 0, 1, 0, 0); s.zapisz(1e7, 0, 0, 1, 0, 0); // 10 mln j. w klatce (warp × 10 przy 0,4 s klatki) — bez resetu
  assert.equal(s.n, 2);
});

test('kamera w lejku: odległość od osi (łamana pierścieni) i promień przekroju tam', () => {
  const pos = new Float64Array([0, 0, 0, -1000, 0, 0, -2000, 0, 0]);
  const rr = new Float64Array([10, 200, 400]);
  const w = kameraWLejku(-1900, 0, 150, pos, rr, 3);
  assert.equal(w.i, 1);
  assert.ok(Math.abs(w.d - 150) < 1e-9 && Math.abs(w.r - 380) < 1e-9 && w.q < 1, 'w lejku (promień liniowo między pierścieniami)');
  assert.ok(kameraWLejku(-1000, 0, 500, pos, rr, 3).q > 1, 'obok lejka');
  assert.ok(Math.abs(kameraWLejku(-500, 300, 0, pos, rr, 3).d - 300) < 1e-9, 'odległość od odcinka osi, nie od pierścienia');
});

// ── WGSL w Node (bez GPU) ──────────────────────────────────────────────────────────────────────────────────────────
const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
function buildMesh(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

test('WGSL: lejek buduje się; wierzchołki z bufora śladu, test głębi, tło z kopii z poziomem, bez nowych barw', () => {
  const { przod, tyl } = createLejekMeshes(new THREE.Texture());
  assert.equal(przod.geometry, tyl.geometry, 'wspólna geometria');
  assert.equal(przod.material.side, THREE.FrontSide);
  assert.equal(tyl.material.side, THREE.BackSide, 'ściany tylne — osobna siatka (z kamerą w lejku)');
  const m = przod.material;
  assert.equal(m.depthTest, true, 'wspólna głębia: planeta bliżej kamery zasłania lejek');
  assert.equal(m.depthWrite, false);
  assert.ok(buildMesh(tyl).fragment.length > 0);
  const s = buildMesh(przod);
  assert.match(s.vertex, /lejekSlad/, 'bufor śladu w wierzchołkach (stała nazwa — jeden kod na wszystkie egzemplarze)');
  assert.match(s.fragment, /textureSampleLevel/);
  assert.doesNotMatch(s.fragment, /textureSample\(/);
  assert.match(s.fragment, /discard/);
  assert.match(s.fragment, /front_facing/, 'ściany tylne tylko z wnętrza');
  // barwy grzbietów wzoru (kopia tafli 1:1)
  for (const c of ['0.07', '0.36', '0.88', '0.24', '0.76', '0.92', '0.98']) assert.ok(s.fragment.includes(c), `barwa wzoru ${c}`);
  // uniformy od zer / stałe (pułapka 46)
  assert.equal(UL.uWakeStrength.value, 0);
  assert.equal(UL.uK.value, 0);
});

test('geometria lejka: pierścienie × (wokół + 1), trójkąty na zewnątrz', () => {
  const g = geometriaLejka(4, 6);
  assert.equal(g.getAttribute('position').count, 4 * 7);
  assert.equal(g.index.count, 3 * 6 * 6);
});

test('tor demo z omijaniem: łamana planera gry (trasa.js) z zaokrąglonym narożnikiem — ciągły, poza kulą', async () => {
  const { zbudujUklad, miejsceStartu, ZIARNO_STARTU } = await import('../src/gra/mapaUkladu.js');
  const { utworzUklad, fizykaNaGre } = await import('../src/gra/uklad.js');
  const { kuleFizyki } = await import('../src/gra/naped/kule.js');
  const { planujTrase } = await import('../src/okrety-szkielet/naped/trasa.js');
  const { torZTrasy, punktToru } = await import('../dema/warp-lejek/skok.js');
  const uk = zbudujUklad(ZIARNO_STARTU), st = miejsceStartu(uk, 2400), u = utworzUklad(st.x, -st.y);
  const kf = kuleFizyki(uk, u), Ef = kf.find((k) => k.id === 'earth');
  // jak scena dema: 90 tys. j. na północny zachód → 90 tys. j. na południowy wschód (kąty gry 230° / 60°)
  const g = [0, 0];
  const pkt = (kat, r) => { const E0 = [0, 0]; fizykaNaGre(u, Ef.x, Ef.y, E0); const gx = E0[0] + Math.cos(kat * Math.PI / 180) * r, gy = E0[1] + Math.sin(kat * Math.PI / 180) * r; return { x: gx - u.X, y: -gy - u.Y, z: 0 }; };
  const a = pkt(230, 90000), b = pkt(60, 90000);
  const pk = [a, ...planujTrase(a, b, kf)].map((q) => { fizykaNaGre(u, q.x, q.y, g); return { x: g[0], y: g[1] }; });
  assert.ok(pk.length >= 3, 'planer objeżdża Ziemię (punkt objazdu)');
  const kg = kf.map((k) => { fizykaNaGre(u, k.x, k.y, g); return { x: g[0], y: g[1], r: k.rOmin }; });
  const tor = torZTrasy(pk, 60000, kg);
  const E = kg[kf.indexOf(Ef)];
  const o = {};
  let prev = null, h0 = null, h1 = 0;
  for (let s = 0; s <= tor.len; s += 100) {
    punktToru(tor, s, o);
    assert.ok(Math.hypot(o.x - E.x, o.y - E.y) >= E.r - 1, `tor poza promieniem omijania (s ${s})`);
    if (prev) assert.ok(Math.hypot(o.x - prev.x, o.y - prev.y) <= 100.5, 'tor ciągły');
    prev = { x: o.x, y: o.y };
    const h = Math.atan2(o.dy, o.dx); if (h0 === null) h0 = h; h1 = h;
  }
  assert.ok(Math.abs(h1 - h0) > 0.8, 'kurs skręca wokół Ziemi');
  // objazd od strony kamery (południe — y gry > y Ziemi) i z dala od Luny (węzeł mapy 96 tys. j., kąt 0,42 rad, R 9 tys. j.)
  assert.ok(pk.slice(1, -1).every((p) => p.y > E.y + 20000), 'punkt objazdu na południe od Ziemi');
  const Lx = E.x + Math.cos(0.42) * 96000, Ly = E.y + Math.sin(0.42) * 96000;
  for (let s = 0; s <= tor.len; s += 500) { punktToru(tor, s, o); assert.ok(Math.hypot(o.x - Lx, o.y - Ly) > 40000, 'tor z dala od Luny'); }
});

// ── BRYŁA (prototyp Gemini 3D — brylaTSL.js) ─────────────────────────────────────────────────────────────────────────
test('bryła: obrys = otoczka prototypu (stożek ellipR 1,85 i czapa dziobowa), czoło zamknięte, denko na końcu śladu', async () => {
  const { BRYLA, promienOtoczki, geometriaBryly } = await import('../src/3d/warp/kilwater/brylaTSL.js');
  const z = BRYLA.zapasPromienia;
  // za czapą sam stożek: 1,85 · (0,62 + sB · 0,212)
  assert.ok(Math.abs(promienOtoczki(-20, 1) - 1.85 * (0.62 + 23.4 * 0.212) * z) < 1e-9);
  // czoło czapy (4,65 + grubość) — promień 0; bez pola (moc 0) przed rufą nic
  assert.ok(promienOtoczki(BRYLA.czolo, 1) < 1e-9 && promienOtoczki(4, 0) < 1e-9);
  // przy kadłubie czapa szersza od stożka (opływa okręt)
  assert.ok(promienOtoczki(0, 1) > promienOtoczki(0, 0) + 1);
  const g = geometriaBryly(8, 6);
  const p = g.getAttribute('position'), n = p.count;
  assert.equal(n, 8 * 7 + 1, 'pierścienie + środek denka');
  assert.equal(p.getY(n - 1), -1, 'środek denka: y = −1 (promień 0 w shaderze)');
  assert.equal(g.getIndex().count, (8 - 1) * 6 * 6 + 6 * 3, 'rura + denko');
});

test('WGSL: bryła buduje się; ślad ze stałą nazwą, szum z layoutem, jedna siatka ścian tylnych, barwy prototypu, marsz z przerwaniem', async () => {
  const { createBrylaMesh } = await import('../src/3d/warp/kilwater/brylaTSL.js');
  const mesh = createBrylaMesh(new THREE.Texture());
  assert.equal(mesh.material.side, THREE.BackSide, 'ściany tylne: ta sama siatka dla kamery poza obrysem i w nim');
  assert.equal(mesh.material.depthTest, true, 'rzecz bliżej oka zasłania bryłę');
  assert.equal(mesh.material.depthWrite, false);
  assert.ok(mesh.renderOrder < -1e6, 'przed taflą (ładowanie i kop tafli kładą się na bryle)');
  const s = buildMesh(mesh);
  assert.match(s.vertex, /brylaSlad/);
  assert.match(s.fragment, /brylaSlad/);
  // widoczność z wolnej kamery: wierzchołki z własną bliską płaszczyzną (z = w − zapas, nie z rzutu kamery), głębia
  // fragmentu z pierwszej widocznej gęstości, kule planet kończą promień
  assert.match(s.vertex, /\.w - \( ?object\.\w+ \* 0\.02 ?\)/, 'bez obcinania bliską płaszczyzną kamery');
  assert.match(s.fragment, /@builtin\( ?frag_depth ?\)/, 'głębia z shadera');
  assert.match(s.fragment, /brylaKule/, 'planety zasłaniają bryłę');
  assert.match(s.fragment, /texture_3d<f32>/, 'szum żyłek z siatki w teksturze (jeden odczyt na oktawę)');
  assert.match(s.fragment, /textureSampleLevel/);
  assert.doesNotMatch(s.fragment, /textureSample\(/);
  assert.match(s.fragment, /loop|for \(/);
  assert.match(s.fragment, /break/);
  // paleta prototypu: szafir → cyjan → biel
  for (const c of ['0.06', '0.34', '0.88', '0.22', '0.76', '0.95', '0.99', '1.55']) assert.ok(s.fragment.includes(c), `barwa prototypu ${c}`);
});

test('bryła: obrys obejmuje wir ładowania i wiązkę (wejście i wyjście w 3D)', async () => {
  const { BRYLA, promienObrysu, promienWiru, promienOtoczki } = await import('../src/3d/warp/kilwater/brylaTSL.js');
  const W = BRYLA.wir;
  // wir: lejek z osią wzdłuż kursu — szeroki wylot za rufą, szyjka przed dziobem, zacisk zwęża
  assert.ok(promienWiru(W.wylot, 1) > promienWiru(W.szyjka, 1) * 4);
  assert.ok(promienWiru(0, 0) > promienWiru(0, 1));
  assert.ok(promienObrysu(0, 0, 1, 1) >= promienWiru(0, 1), 'obrys mieści powłokę wiru');
  assert.equal(promienObrysu(0, 0, 0, 0), promienOtoczki(0, 0), 'bez wiru i wiązki — otoczka prototypu');
  // wiązka od środka kadłuba do końca
  assert.ok(promienObrysu(20, 0, 0, 0, 30) > 0.9 && promienObrysu(40, 0, 0, 0, 30) === 0);
});

test('bryła: ogon zbiega się (wąski / średni), przy rufie jak prototyp; szeroki = prototyp; shader ma ten sam wzór', async () => {
  const { BRYLA, BRYLA_OGON, BRYLA_OGON_DOMYSLNY, rozchylOgona, promienOtoczki, promienObrysu, createBrylaMesh } =
    await import('../src/3d/warp/kilwater/brylaTSL.js');
  const { PRZELACZNIK_OGONA_BRYLY } = await import('../src/gra/naped/obrazSkoku.js');
  assert.equal(BRYLA_OGON.szeroki, 0);
  assert.ok(BRYLA_OGON.waski > BRYLA_OGON.sredni && BRYLA_OGON.sredni > 0);
  assert.ok(BRYLA_OGON_DOMYSLNY in BRYLA_OGON);
  // przełącznik w grze: te same klucze co tabela, domyślny ten sam
  assert.deepEqual(PRZELACZNIK_OGONA_BRYLY.opcje.map((o) => o.wartosc).sort(), Object.keys(BRYLA_OGON).sort());
  assert.equal(PRZELACZNIK_OGONA_BRYLY.domyslna, BRYLA_OGON_DOMYSLNY);
  assert.equal(PRZELACZNIK_OGONA_BRYLY.tryb, 'naZywo');
  // k = 0 — dokładnie prototyp
  for (const s of [-160, -40, 0, 3]) assert.equal(promienOtoczki(s, 1, 0), promienOtoczki(s, 1));
  // przy rufie (1 j. za nią) prawie jak prototyp; na końcu ogona (115° łuku) wąski ≪ średni ≪ prototyp
  const sKoniec = 3.4 - BRYLA.ogon;
  const r = (k, s) => promienOtoczki(s, 0, k);
  assert.ok(r(BRYLA_OGON.waski, 2.4) > 0.97 * r(0, 2.4));
  assert.ok(r(BRYLA_OGON.waski, sKoniec) < 0.6 * r(BRYLA_OGON.sredni, sKoniec));
  assert.ok(r(BRYLA_OGON.sredni, sKoniec) < 0.35 * r(0, sKoniec));
  // szerokość ograniczona: g(sB) < 1 / k
  for (const k of [BRYLA_OGON.waski, BRYLA_OGON.sredni]) assert.ok(rozchylOgona(1e6, k) < 1 / k);
  // obrys podaje zbieg dalej
  assert.equal(promienObrysu(-60, 0, 0, 0, -1e9, BRYLA_OGON.waski), promienOtoczki(-60, 0, BRYLA_OGON.waski));
  // shader: g(sB) = sB / (1 + sB · k) w otoczce i w gęstości (szerokość stożka i rozchylenie żyłek)
  const { fragment } = buildMesh(createBrylaMesh(new THREE.Texture()));
  const k = (fragment.match(/\( (\w+) \/ \( 1\.0 \+ \( \1 \* object\.\w+ \) \) \)/g) || []).length;
  assert.ok(k >= 2, `wzór zbiegu w WGSL (${k})`);
});
