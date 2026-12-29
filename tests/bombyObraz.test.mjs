// Bomby nowej gry — OBRAZ (`src/3d/bomby/`): WGSL materiałów kłębów, smug, poświat, kadłubków i kul budowany w Node
// (bez GPU), wierzchołki z `modelViewMatrix` (duże liczby świata tylko na CPU — nie `cameraViewMatrix` z pozycją świata),
// pule efektów: pozycje względem początku klatki, bez alokacji ponad pule; tekstura szumu jak w demie.
// node --test tests/bombyObraz.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';

const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
const renderer = new THREE.WebGPURenderer({ canvas });
renderer.hasFeature = () => false;
renderer.highPrecision = true;         // jak w grze (Core3D): modelViewMatrix składany na CPU w double
function buildRender(mesh) {
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = mesh.material; b.scene = new THREE.Scene(); b.camera = new THREE.PerspectiveCamera(); b.context.material = mesh.material;
  b.build();
  return { vertex: b.vertexShader, fragment: b.fragmentShader };
}

test('bomby: WGSL kłębów, smug, poświat, kadłubków i kul buduje się; wierzchołki z modelViewMatrix', async () => {
  const { utworzEfektyBomb } = await import('../src/3d/bomby/efektyBomb3D.js');
  const { utworzKuleBomb } = await import('../src/3d/bomby/kuleBomb3D.js');
  const grupa = new THREE.Group();
  const e = utworzEfektyBomb({ grupa, kulMax: 64, sladowMax: 4, punktowSladu: 16, poswiatMax: 32, kadlubkowMax: 4 });
  const k = utworzKuleBomb(grupa);
  for (const m of [...e.siatki, k.siatki[0], k.siatki[k.siatki.length - 1]]) {
    const w = buildRender(m);
    assert.ok(w.vertex.length > 100 && w.fragment.length > 100, `${m.name}: WGSL`);
    if (/kłęby|smugi|poświaty/.test(m.name)) assert.ok(!/cameraViewMatrix/.test(w.vertex), `${m.name}: bez cameraViewMatrix w wierzchołkach`);
  }
});

test('bomby: pule efektów — pozycje względem początku klatki (małe liczby przy dużym świecie)', async () => {
  const { utworzEfektyBomb } = await import('../src/3d/bomby/efektyBomb3D.js');
  const grupa = new THREE.Group();
  const e = utworzEfektyBomb({ grupa, kulMax: 64, sladowMax: 4, punktowSladu: 16, poswiatMax: 32, kadlubkowMax: 4 });
  const P = [5.2e6, -3.1e6, 40];
  e.poczatekKlatki(P[0], P[1], P[2]);
  e.kleb(P[0] + 100, P[1] - 50, P[2] + 10, 10, 0, 0, 20, 60, 5, 0.5, 0.3, 0.3, 0.3);
  e.swiatlo(P[0] + 7, P[1], P[2], P[0] + 7, P[1], P[2], 30, 1, 1, 1, 5, 2);
  const s = e.slad(3, 20, 3, 0.4, 0.8, 0.8, 0.8);
  e.punktSladu(s, P[0], P[1], P[2], true); e.punktSladu(s, P[0] + 200, P[1], P[2], true);
  const kam = { przod: [0, 0.64, -0.77], prawo: [1, 0, 0], gora: [0, 0.77, 0.64], oko: [P[0], P[1] - 3000, P[2] + 3600] };
  e.klatka(0.1, kam, [0.4, -0.3, 0.86]);
  const st = e.stats();
  assert.equal(st.kleby, 1); assert.equal(st.poswiaty, 1); assert.equal(st.segmenty, 1);
  const kl = e.siatki[1].geometry.attributes.iKlA.data.array;
  // 100 + prędkość 10 j/s z oporem 0,6/s przez 0,1 s
  assert.ok(Math.abs(kl[0] - (100 + 10 * Math.exp(-0.06) * 0.1)) < 1e-3 && Math.abs(kl[1] + 50) < 1e-3, `kłąb względem początku: ${kl[0]}, ${kl[1]}`);
  const pw = e.siatki[2].geometry.attributes.iPwA.data.array;
  assert.ok(Math.abs(pw[0] - 7) < 1e-6, 'poświata względem początku');
  // w próżni kłąb nie unosi się i nie dryfuje z wiatrem: tylko własna prędkość z oporem
  e.klatka(0.1, kam, null);
  assert.equal(kl[2], 10 + 0, 'z bez wyporu i bez gruntu');
});

test('bomby: tekstura szumu taka jak w demie (te same liczby przy tym samym ziarnie)', async () => {
  const { danePolaSzumu } = await import('../src/3d/bomby/efektyBomb3D.js');
  const { danePolaSzumu: demo } = await import('../dema/miasto-lot/efektyDymu.js');
  const a = danePolaSzumu(32, 7), b = demo(32, 7);
  assert.deepEqual(Array.from(a), Array.from(b));
});

// ── FALA KULISTA (warstwa DIST, prośba użytkownika 2026-12-15: „fajna fala uderzeniowa, tylko kulista”)

test('fala kulista: WGSL buduje się; warstwa DIST, mieszanie (One, One), strona tylna, środek z modelViewMatrix', async () => {
  const { utworzFaleKuliste } = await import('../src/3d/bomby/falaKulista3D.js');
  const { FX_DISTORT_LAYER } = await import('../src/3d/fx/fxFrame.js');
  const grupa = new THREE.Group();
  const P = utworzFaleKuliste(grupa, 2);
  const m = P.siatki[0];
  assert.equal(m.layers.mask, 1 << FX_DISTORT_LAYER, 'tylko warstwa DIST');
  const mat = m.material;
  assert.equal(mat.side, THREE.BackSide);
  assert.equal(mat.blending, THREE.CustomBlending);
  assert.equal(mat.blendSrc, THREE.OneFactor); assert.equal(mat.blendDst, THREE.OneFactor);
  assert.equal(mat.premultipliedAlpha, false, 'bez mnożenia przez alfę (warstwa DIST sumuje przesunięcia)');
  assert.equal(mat.depthTest, false); assert.equal(mat.depthWrite, false);
  assert.equal(P.siatki[1].material, mat, 'jeden materiał na pulę (jeden pipeline)');
  const w = buildRender(m);
  assert.ok(w.vertex.length > 100 && w.fragment.length > 100, 'WGSL');
  assert.ok(!/cameraViewMatrix/.test(w.vertex), 'wierzchołki bez cameraViewMatrix (duże liczby świata)');
  assert.ok(/vFalaKulistaSrodek/.test(w.fragment), 'środek kuli z wierzchołków (varying)');
});

test('fala kulista: profil powłoki — pierścień na brzegu, odwrotna fala w środku, zero w środku, bez NaN', async () => {
  const { zgiecieFali, normaPowloki } = await import('../src/3d/bomby/falaKulista3D.js');
  for (const [R, w] of [[1000, 100], [1600, 150], [300, 60], [50, 40]]) {
    const n = normaPowloki(R, w);
    assert.ok(n > 0 && Number.isFinite(n), `norma ${R}/${w}`);
    let mx = 0, bMx = 0, mn = 0;
    for (let i = 0; i <= 2000; i++) {
      const b = (R + 4 * w) * i / 2000, v = zgiecieFali(b, R, w) * n;
      assert.ok(Number.isFinite(v), `skończone: b=${b}`);
      if (v > mx) { mx = v; bMx = b; }
      if (v < mn) mn = v;
    }
    assert.ok(Math.abs(mx - 1) < 0.02, `szczyt = 1 po normie (${mx})`);
    assert.ok(bMx > R - 0.5 * w && bMx < R + 1.2 * w, `szczyt przy brzegu kuli (${bMx} wobec R ${R})`);
    if (R / w >= 3) assert.ok(mn < -0.1 && mn > -0.9, `odwrotna fala przed brzegiem (${mn})`);
    assert.ok(Math.abs(zgiecieFali(0, R, w)) < 1e-12, 'w środku zero');
    assert.ok(Math.abs(zgiecieFali(R + 6 * w, R, w) * n) < 0.05, 'daleko za brzegiem prawie zero');
  }
  // niezależne od skali (przesunięcie zależy od kształtu, nie od jednostek)
  assert.ok(Math.abs(zgiecieFali(950, 1000, 100) - zgiecieFali(9500, 10000, 1000)) < 1e-6);
  // skrajne liczby: bez NaN i nieskończoności
  for (const [b, R, w] of [[1e5, 10, 1e-3], [0.5, 1e-3, 1e-3], [3000, 2000, 0.01], [1999.9, 2000, 0.01]]) {
    assert.ok(Number.isFinite(zgiecieFali(b, R, w)), `${b}/${R}/${w}`);
  }
});

test('fala kulista: pula — pozycje względem grupy, skala opisana na kuli, pełna pula i zerowa siła bez fali', async () => {
  const { utworzFaleKuliste, FALA_KULISTA } = await import('../src/3d/bomby/falaKulista3D.js');
  const grupa = new THREE.Group();
  grupa.position.set(5.2e6, -3.1e6, 40);
  const P = utworzFaleKuliste(grupa, 2);
  P.poczatek();
  assert.equal(P.ustaw(120, -40, 5, 1000, 100, 30, 0, 0.2, 0.7), true);
  assert.equal(P.ustaw(0, 0, 0, 200, 0, -20, FALA_KULISTA.rodzaj.KULA), true);
  assert.equal(P.ustaw(0, 0, 0, 200, 10, 5), false, 'pula pełna');
  assert.equal(P.n, 2);
  const [a, k] = P.siatki;
  assert.deepEqual([a.position.x, a.position.y, a.position.z], [120, -40, 5]);
  assert.ok(Math.abs(a.scale.x - (1000 + FALA_KULISTA.zapas * 100) / FALA_KULISTA.wpisanie) < 1e-9, 'kula rysowana z zapasem ogona profilu');
  assert.ok(a.visible && k.visible);
  assert.equal(k.userData.rodzaj, 1); assert.equal(k.userData.norma, FALA_KULISTA.normaKuli); assert.ok(k.userData.amp < 0, 'implozja do środka');
  P.poczatek();
  assert.equal(P.n, 0); assert.ok(!a.visible && !k.visible, 'początek klatki chowa fale');
  assert.equal(P.ustaw(0, 0, 0, 500, 50, 0), false, 'zerowa siła — bez fali');
  assert.equal(P.ustaw(0, 0, 0, 0, 50, 10), false, 'zerowy promień — bez fali');
});

// Obraz z faktycznego rekordu migawki, bez uruchamiania GPU. Kamera w odległym układzie świata.
async function scenaDetonacji() {
  const { ObrazBomb } = await import('../src/gra/bomby/obraz.js');
  const X = 6e6, Y = -6e6;
  const ctx = { u: { X, Y }, okr3d: { grupa: new THREE.Group() }, fiz: { bomby: {} } };
  const cam = { cel: [X, Y, 0], position: { x: X, y: Y, z: 5000 }, przod: [0, 0, -1], prawo: [1, 0, 0], gora: [0, 1, 0], fov: 50 };
  const o = new ObrazBomb(ctx);
  const klatka = (t) => o.przedRenderem(t, 1, cam);
  const bomba = (nr) => {
    ctx.fiz.bomby.lustro = { n: 0, nZd: 1, zd: new Float64Array([nr, 300, -170, 35, 1, 1, 0, 0]) };
    o.poKroku();
  };
  return { ctx, o, klatka, bomba, cam };
}

test('Supernova: materiały, zapadanie, zapłon, pauza, wygaszenie i reset', async () => {
  const { o, klatka, bomba, cam } = await scenaDetonacji();
  cam.position.z = 18000;
  bomba(2);
  const [g, d] = o.supernovy.siatki;
  for (const m of [g, d]) {
    const wgsl = buildRender(m);
    assert.ok(wgsl.vertex.length > 100 && wgsl.fragment.length > 100);
    assert.ok(m.material.depthTest && !m.material.depthWrite);
  }
  klatka(0.45);
  assert.ok(g.visible && d.visible && o.stat.fale === 1 && o.kadr.w === 0);
  const r = g.scale.x;
  klatka(0.78);
  assert.ok(g.scale.x < r);
  klatka(0.85);
  assert.ok(o.kadr.w > 0 && o.stat.fale === 1);
  klatka(1.7);
  assert.ok(g.scale.x > 1000 && d.scale.x > 4000 && o.stat.poswiaty > 100);
  const rd = d.scale.x;
  o.trybFali = 'brak';
  klatka(1.7);
  assert.equal(o.stat.fale, 0);
  assert.equal(d.scale.x, rd);
  klatka(6);
  assert.ok(!g.visible && d.visible);
  klatka(8);
  assert.ok(!g.visible && !d.visible && !o.wybuchy.length);
  bomba(2);
  klatka(1);
  o.poResecie();
  assert.ok(o.supernovy.siatki.every(m => !m.visible));
});

test('obiektyw zapamiętuje rzut, nie sumuje błysków, działa w pauzie i wygasa do zera', async () => {
  const { o, klatka, bomba, cam } = await scenaDetonacji();
  bomba(0);
  klatka(0.025);
  const szczyt = o.kadr.w;
  assert.ok(szczyt > 0 && szczyt <= 3);
  bomba(0);
  klatka(0.025);
  assert.equal(o.kadr.w, szczyt);
  const x = o.kadr.x;
  cam.position.x += 1200;
  klatka(0.22);
  assert.ok(o.kadr.w < szczyt && o.slad.w > 0);
  assert.equal(o.kadr.x, x, 'powidok pozostaje na matrycy przy ruchu kamery');
  o.mocKamery = 0;
  klatka(0.22);
  assert.equal(o.kadr.w + o.slad.w, 0);
  o.mocKamery = 1;
  klatka(1.2);
  assert.equal(o.kadr.w + o.slad.w, 0);
  o.poResecie();
  cam.position.x += 5e4;
  bomba(0);
  klatka(0.03);
  assert.equal(o.kadr.w + o.slad.w, 0, 'błysk poza kadrem');
});

test('drobiny plazmy ciągną ogon na zewnątrz w chwili powrotu, znikają po zapadnięciu', async () => {
  const { o, klatka, bomba } = await scenaDetonacji();
  bomba(1);
  klatka(1.18);
  const { geometry: g } = o.efekty.siatki[2];
  const pw = g.attributes.iPwA.data.array;
  let doSrodka = 0;
  for (let i = 0; i < g.instanceCount * 12; i += 12) {
    if (pw[i + 11] !== 0) continue;
    const a = (pw[i] - 300) ** 2 + (pw[i + 1] + 170) ** 2 + (pw[i + 2] - 35) ** 2;
    const b = (pw[i + 4] - 300) ** 2 + (pw[i + 5] + 170) ** 2 + (pw[i + 6] - 35) ** 2;
    if (a < b) doSrodka++;
  }
  assert.ok(doSrodka > 40);
  // Ta sama pula zawiera również aktywne łuki plazmy (rodzaj 1).
  const bezDrobin = () => {
    for (let i = 0; i < g.instanceCount * 12; i += 12) assert.notEqual(pw[i + 11], 0);
  };
  o.trybDetonacji = 'blysk';
  klatka(1.18);
  bezDrobin();
  o.trybDetonacji = 'powrot';
  klatka(1.3);
  bezDrobin();
});

test('detonacja: lokalny błysk, powrót za frontem, pauza i zmiana obu przełączników na żywo', async () => {
  const { o, klatka, bomba } = await scenaDetonacji();
  bomba(0);
  klatka(0.02);
  assert.equal(o.blysk, 0, 'brak globalnego podbicia bloomu');
  const pw = o.efekty.siatki[2].geometry.attributes.iPwA.data.array;
  assert.deepEqual([...pw.slice(0, 3)], [300, -170, 35]);
  assert.ok(pw[7] > 1 && pw[11] === 3 && o.stat.poswiaty >= 2, 'białe centrum HDR i ciepła łuna');
  klatka(1.05);
  assert.equal(o.stat.powroty, 1);
  const [front, powrot] = o.fale.siatki, R = powrot.userData.R, F = front.userData.R;
  assert.ok(front.userData.amp > 0 && powrot.userData.amp < 0 && R < F);
  klatka(1.05);
  assert.equal(powrot.userData.R, R);
  klatka(1.34);
  assert.ok(powrot.userData.R < R && front.userData.R > F, 'promienie biegną w przeciwnych kierunkach');
  o.trybDetonacji = 'blysk';
  klatka(1.34);
  assert.equal(o.stat.fale, 1);
  o.trybDetonacji = 'powrot';
  o.trybFali = 'brak';
  klatka(1.34);
  assert.equal(o.stat.fale, 0);
  o.poResecie();
  o.trybDetonacji = 'klasyczny';
  bomba(0);
  klatka(0.02);
  assert.ok(o.blysk > 0 && o.stat.poswiaty === 1, 'klasyczny błysk');
});

test('plazma: soczewka przed zapłonem, ujemna powłoka przed zapadnięciem i koniec w chwili drugiego błysku', async () => {
  const { o, klatka, bomba } = await scenaDetonacji();
  bomba(1);
  klatka(0.08);
  assert.equal(o.stat.powroty, 0);
  assert.equal(o.fale.siatki[0].userData.rodzaj, 1);
  klatka(0.19);
  assert.ok(o.stat.poswiaty >= 2);
  klatka(1.08);
  assert.equal(o.stat.powroty, 1);
  klatka(1.29);
  assert.equal(o.stat.powroty, 0);
  assert.ok(o.stat.poswiaty > 0);
});

test('reaktor przy niedostępności nowego efektu: jeden impuls z komory bez bomb, powrót mniejszy od frontu, wygaszenie i reset', async () => {
  const { ObrazWnetrznosci } = await import('../src/gra/wnetrznosci/obraz.js');
  const { ctx, o, klatka } = await scenaDetonacji();
  ctx.impulsReaktora = (...args) => o.impulsReaktora(...args);
  const wn = new ObrazWnetrznosci(ctx);
  wn.reaktor.ustawWariant('dawny');
  const ok = { id: 2, stan: { n: 0 }, model: { zRamy: (x, y, z) => [x + 80, y, z] } };
  wn._punktKadluba = () => false;
  wn.wybuchReaktora(ok, 20, -40, 35, 1000, 5);
  assert.equal(o.nReaktorow, 1);
  klatka(5.03);
  assert.ok(o.stat.poswiaty >= 2 && o.nSwiatel === 1);
  assert.deepEqual(o.fale.siatki[0].position.toArray(), [100, -40, 35]);
  klatka(5.5);
  const R = o.fale.siatki[0].userData.R;
  klatka(5.84);
  assert.equal(o.stat.powroty, 1);
  assert.ok(o.fale.siatki[0].userData.R < R);
  klatka(6.7);
  assert.equal(o.nReaktorow, 0);
  assert.equal(o.stat.poswiaty + o.stat.fale, 0);
  o.impulsReaktora([0, 0, 50], 7, 150, 2);
  klatka(7.05);
  o.poResecie();
  klatka(0);
  assert.equal(o.nReaktorow + o.fale.n + o.nSwiatel + o.efekty.siatki[2].geometry.instanceCount, 0);
});

test('nowy wybuch reaktora: sama refrakcja razem z pierścieniem światła i dryfem okrętu, bez dawnego błysku i świateł', async () => {
  const { promienPierscienia, czasDoBlysku, czasZapasci } = await import('../src/3d/wybuchReaktora/fable/index.js');
  const { o, klatka } = await scenaDetonacji();
  o.impulsReaktora([0, 0, 50], 5, 102, 2, { vx: 40, vy: 0, vz: 0, L: 600, pierscien: promienPierscienia, zapasc: czasZapasci(600) });
  klatka(5.06);
  assert.equal(o.stat.fale, 1); assert.equal(o.fale.siatki[0].userData.rodzaj, 1, 'zapaść: soczewka do środka');
  const b = czasDoBlysku(600);
  klatka(5.3); assert.equal(o.stat.fale, 0, 'przy dysku kulista fala milczy');
  klatka(5.84); assert.equal(o.stat.powroty, 1);
  klatka(5 + b + 0.1);
  assert.equal(o.stat.fale, 1); assert.equal(o.stat.poswiaty + o.nSwiatel, 0);
  const u = o.fale.siatki[0];
  assert.ok(Math.abs(u.userData.R - promienPierscienia(b + 0.1, 600)) < 1e-6 && Math.abs(u.position.x - 40 * (b + 0.1)) < 1e-6);
  klatka(9); assert.equal(o.nReaktorow, 0);
});
