// City builder na planecie (start z orbity strony budowy): czysta logika miejsca — układ lokalny, przesunięcia po
// stycznej, słońce w miejscu i obrót planety do pory, środek miasta na mapie terenu, pokrycie, pytanie „co jest w (x, y)”.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ukladMiejsca, przesunKierunek, lokalneMetry, slonceWMiejscu, obrotDlaPory, obrocY, srodekMiasta, pakujPokrycie,
  mapaWMiescie, sredniaBarwa, POKRYCIE, cssPoTonach, zapiszOdlegloscBrzegu, JEDNOSTKI_BRZEGU
} from '../dema/budowa-miasta/miejscePlanety.js';
import { uvToDir, dirToUv } from '../src/3d/planetGen/planetGenPlace.js';

const blisko = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg}: ${a} ≠ ${b}`);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

test('budowa: pogoda przesuwa jedno pole, pauza zatrzymuje wiatr, noc wygasza słońce', async () => {
  const { poleChmur } = await import('../dema/budowa-miasta/pogoda3D.js');
  const { utworzNiebo } = await import('../dema/budowa-miasta/kamera3D.js');
  const { Vector3, Color } = await import('three/webgpu');
  const { uniform } = await import('three/tsl');
  const pole = poleChmur(96);
  assert.deepEqual(pole, poleChmur(96));
  assert.ok(pole.some(x => x > 168) && pole.some(x => x < 120));
  const kierunekSlonca = new Vector3(1, 0, 1).normalize();
  const niebo = utworzNiebo({ uTlo: uniform(new Color()), kierunekSlonca });
  const { U, pogoda } = niebo;
  assert.equal(U.uKierSlonca.value, kierunekSlonca);
  pogoda.krok(1);
  const p = pogoda.wiatr.value.clone();
  pogoda.krok(0);
  assert.deepEqual(pogoda.wiatr.value, p);
  pogoda.krok(1);
  assert.ok(pogoda.wiatr.value.distanceTo(p) > 0);
  niebo.ustawPore(true);
  assert.equal(U.uDzien.value, 0);
  niebo.ustawPore(false);
  assert.equal(U.uDzien.value, 1);
});

test('budowa: skrót lądowania ustawia wypalenie i odsłania drogi bez stanu pośredniego', async () => {
  const { utworzTerenMiejsca } = await import('../dema/budowa-miasta/terenMiejsca3D.js');
  const { utworzMaterialGruntu } = await import('../src/3d/miasto/gruntMiasta3D.js');
  const { RODZAJE } = await import('../src/game/cityPlan/grunt/przekroje.js');
  const { material, U } = utworzMaterialGruntu({ rodzaje: RODZAJE });
  const t = utworzTerenMiejsca({ material, UG: U, rodzaje: RODZAJE });
  const graf = material.colorNode;
  t.ukryjPoczatki(0, 0, 120, true);
  t.spalenie(0, 0, 420, 0);
  assert.equal(t.U.uUkryjDrogi.value, 1);
  assert.equal(t.U.uSpalenie.value, 0);
  t.ukryjPoczatki(0, 0, 120, false);
  t.spalenie(0, 0, 420, 1);
  assert.equal(t.U.uUkryjDrogi.value, 0);
  assert.equal(t.U.uSpalenie.value, 1);
  assert.equal(material.colorNode, graf);
  material.dispose();
});

test('budowa: z niskiego kąta widać tarczę zachodu i kamera pozostaje nad dachami', async () => {
  const { utworzKamere3D, KAMERA3D } = await import('../dema/budowa-miasta/kamera3D.js');
  const k = utworzKamere3D({ R: 6000, wysokoscPod: () => 110 });
  const w = { x: 0, y: 0, kurs: 0 };
  k.st.el = 4.5;
  k.st.d = 300;
  k.ogranicz(w);
  k.ustaw(w, 1440, 900);
  assert.ok(k.kam.position.z >= 110 + KAMERA3D.nadDachem - 1e-5);
  assert.ok(k.st.fov / 2 - k.st.el > 10);
});

test('budowa na planecie: jazda nad dachami bez skoków, za nimi wraca odległość gracza', async () => {
  const { utworzKamere3D, utworzWysokosci, KAMERA3D, ZBOCZE_DACHU } = await import('../dema/budowa-miasta/kamera3D.js');
  const domy = Array.from({ length: 40 }, (_, i) => ({ klocek: 'a', x: (i % 8) * 45, y: Math.floor(i / 8) * 45, dl: 30, gl: 23 }));
  const H = utworzWysokosci({ wys: new Map(), cytadela: () => ({ x: -600, y: 0 }), wysBudynku: (b) => 20 + ((b.x * 7 + b.y * 3) % 60), zbocze: ZBOCZE_DACHU });
  H.przebuduj([domy]);
  const k = utworzKamere3D({ R: 6000, wysokoscPod: H.wysokoscPod, poziom: () => 0 }), w = { x: -900, y: 90, kurs: 0 };
  k.st.d = 250; k.st.el = 14;
  let z = null;
  for (let i = 0; i < 1600; i++) {
    w.x += 1; k.ogranicz(w); k.ustaw(w, 1600, 900);
    const p = k.kam.position;
    assert.ok(p.z >= H.wysokoscPod(p.x, p.y) + KAMERA3D.nadDachem - 1e-3, `oko w dachu przy x ${w.x}`);
    if (z !== null) assert.ok(Math.abs(p.z - z) < 3.2, `skok ${(p.z - z).toFixed(1)} m przy x ${w.x}`);
    z = p.z;
  }
  assert.ok(Math.abs(k.st.d - 250) < 1e-6 && Math.abs(k.st.el - 14) < 1e-6);
});

test('układ lokalny: ortonormalny, wschód = rosnące u mapy planety, północ = rosnące v', () => {
  for (const [u, v] of [[0.3, 0.6], [0.81, 0.22], [0.05, 0.5]]) {
    const d = uvToDir(u, v);
    const { gora, wschod, polnoc } = ukladMiejsca(d);
    for (const [a, b] of [[gora, wschod], [gora, polnoc], [wschod, polnoc]]) blisko(dot(a, b), 0, 1e-12, 'prostopadłe');
    for (const w of [gora, wschod, polnoc]) blisko(dot(w, w), 1, 1e-12, 'jednostkowe');
    const pe = dirToUv(przesunKierunek(d, 20000, 0, 5675)), pn = dirToUv(przesunKierunek(d, 0, 20000, 5675));
    assert.ok(pe.u > u && Math.abs(pe.v - v) < 1e-5, 'wschód → u rośnie (v — tylko krzywizna stycznej)');
    assert.ok(pn.v > v, 'północ → v rośnie');
  }
});

test('przesunięcie po stycznej wraca w metrach lokalnych', () => {
  const d = uvToDir(0.42, 0.37);
  const [e, n] = lokalneMetry(d, przesunKierunek(d, 3500, -1200, 5675), 5675);
  blisko(e, 3500, 1e-6, 'wschód');
  blisko(n, -1200, 1e-6, 'północ');
});

test('obrót planety daje zadaną wysokość słońca w miejscu (słońce w +X)', () => {
  for (const [u, v] of [[0.3, 0.6], [0.7, 0.35], [0.12, 0.52]]) {
    const d = uvToDir(u, v);
    for (const el of [34, 10, -30]) {
      const dw = obrocY(d, obrotDlaPory(d, el));
      blisko(slonceWMiejscu(dw, [1, 0, 0]).el, el, 1e-6, `wysokość ${el}°`);
    }
  }
});

test('środek miasta: suchy punkt najbliżej środka mapy, rzeka przez środek', () => {
  const n = 256, cellM = 20, cover = new Uint8Array(n * n).fill(POKRYCIE.LAS);
  for (let y = 0; y < n; y++) for (let x = 120; x < 136; x++) cover[y * n + x] = POKRYCIE.WODA;   // rzeka 320 m przez środek
  const s = srodekMiasta(cover, n, cellM, { suchy: 460 });
  assert.ok(s.suche, 'znalezione');
  assert.ok(s.doWody >= 460, `do wody ${s.doWody}`);
  assert.ok(s.odSrodka < 900, `od środka ${s.odSrodka}`);
  // ten sam wynik przy ponownym liczeniu (bez losowości)
  assert.deepEqual(srodekMiasta(cover, n, cellM, { suchy: 460 }), s);
});

test('woda: brzeg i płycizny w metrach nie skaczą po podmianie mapy, kolor i klasy zostają', () => {
  for (const cellM of [40, 20]) {
    const n = 800 / cellM, cover = new Uint8Array(n * n);
    for (let i = 0; i < cover.length; i++) if (i % n < n / 2) cover[i] = POKRYCIE.LAKA;
    const przed = cover.slice();
    const albedo = new Uint8ClampedArray(n * n * 4).fill(83);
    zapiszOdlegloscBrzegu(albedo, cover, n);
    assert.deepEqual(cover, przed);
    const a = i => albedo[i * 4 + 3];
    assert.equal(a(n / 2 - 1), 0);
    assert.equal(a(n / 2), JEDNOSTKI_BRZEGU);
    assert.equal(a(n - 1), 255);
    assert.equal(a(n), 0, 'brak zawijania wiersza');
    const x = n / 2 + 80 / cellM;
    const d = ((a(x - 1) + a(x)) / (2 * JEDNOSTKI_BRZEGU) - 0.5) * cellM;
    blisko(d, 80, 1e-6, 'odległość na tej samej płyciźnie');
    assert.ok(albedo.every((v, j) => j % 4 === 3 || v === 83));
    cover.fill(POKRYCIE.WODA);
    zapiszOdlegloscBrzegu(albedo, cover, n);
    assert.equal(a(0), 255, 'morze bez lądu');
  }
});

test('woda: okresowe nachylenie fal jest powtarzalne, zmienne w obu osiach i bez średniego przechyłu', async () => {
  const { widmoWody } = await import('../dema/budowa-miasta/woda3D.js');
  const t = widmoWody();
  assert.deepEqual(t, widmoWody());
  for (const kanal of [0, 1]) {
    let suma = 0, energia = 0;
    for (let j = kanal; j < t.length; j += 4) {
      suma += t[j] - 128;
      energia += (t[j] - 128) ** 2;
    }
    assert.ok(Math.abs(suma * 4 / t.length) < 0.5);
    assert.ok(energia * 4 / t.length > 100);
  }
});

test('trawa na planecie: woda i piasek bez kęp, rzadsze runo w lesie, normalne bez zmian', () => {
  const c = POKRYCIE, cover = Uint8Array.of(c.WODA, c.PIASEK, c.LAS, c.LAKA);
  const xy = Uint8Array.of(11, 12, 21, 22, 31, 32, 41, 42);
  const p = pakujPokrycie(cover, 2, xy);
  assert.equal(p[0], 0);
  assert.equal(p[4], 0);
  assert.ok(p[8] > 0 && p[8] < p[12]);
  assert.equal(p[9], 255);
  assert.equal(p[12], 255);
  assert.deepEqual(p.filter((_, i) => i % 4 >= 2), xy);
  assert.deepEqual(cover, Uint8Array.of(c.WODA, c.PIASEK, c.LAS, c.LAKA));
});

test('trawa: droga i ścieżka wycinają źdźbła, trawnik zostaje krótki, cofnięcie przywraca łąkę', async () => {
  const { rzutGruntu, BOK_MASKI, N_MASKI } = await import('../dema/budowa-miasta/maskaTrawy.js');
  const { R } = await import('../src/game/cityPlan/grunt/przekroje.js');
  const dane = new Uint8Array(N_MASKI ** 2);
  const px = v => Math.floor(v * N_MASKI / BOK_MASKI);
  const czytaj = (x, y) => dane[px(y) * N_MASKI + px(x)];
  const prostokat = (typ, x, y, w, h) => ({
    visible: true, position: { x: 100 + x, y: -300 + y },
    geometry: {
      boundingBox: { min: { x: 0, y: 0 }, max: { x: w, y: h } },
      attributes: { position: { array: [0, 0, 0, w, 0, 0, w, h, 0, 0, h, 0] }, pow: { array: [typ, 0, 0, 0] } },
      index: { array: [0, 1, 2, 0, 3, 2] }
    }
  });
  const droga = prostokat(R.jezdnia, -30, -10, 52, 48);
  const sciezka = prostokat(R.sciezka, 40, 4, 3, 26);
  const trawnik = prostokat(R.trawnik, 15, 5, 40, 20);
  rzutGruntu(dane, [droga, sciezka, trawnik], 100, -300);
  assert.equal(czytaj(18, 8), 0);
  assert.equal(czytaj(41, 13), 0);
  assert.equal(czytaj(37, 15), 128);
  assert.equal(czytaj(23, 1), 255);
  assert.equal(czytaj(380, 100), 255, 'przecięcie lewej granicy okna nie owija rastra');
  droga.visible = false;
  rzutGruntu(dane, [droga, trawnik], 100, -300);
  assert.equal(czytaj(3, 1), 255);
  assert.equal(czytaj(18, 8), 128);
  const tunel = prostokat(R.jezdnia, 10, 10, 50, 20);
  for (let i = 2; i < 12; i += 3) tunel.geometry.attributes.position.array[i] = -6;
  const dzialki = new Map([[1, [[120, -290], [130, -280], [120, -270], [110, -280]]]]);
  rzutGruntu(dane, [tunel], 100, -300, dzialki);
  assert.equal(czytaj(35, 18), 255, 'łąka nad zamkniętym tunelem');
  assert.equal(czytaj(20, 21), 0, 'obrócona działka budowli osobnej');
  assert.equal(czytaj(12, 12), 255, 'narożnik poza obrysem działki');
  tunel.geometry.attributes.position.array[2] = 0;
  rzutGruntu(dane, [tunel], 100, -300);
  assert.equal(czytaj(35, 18), 0, 'otwarty zjazd do tunelu');
  assert.equal(czytaj(35, 9.6), 0, 'mur wykopu zajmuje pas za drogą');
  assert.equal(czytaj(35, 8), 255, 'poza murem łąka zostaje');
});

test('trawa: płaty zakotwiczone w świecie, nieruchoma kamera bez wysyłki, z daleka tylko darń', async () => {
  const { utworzTerenMiejsca } = await import('../dema/budowa-miasta/terenMiejsca3D.js');
  const { utworzMaterialGruntu } = await import('../src/3d/miasto/gruntMiasta3D.js');
  const { RODZAJE: rodzaje } = await import('../src/game/cityPlan/grunt/przekroje.js');
  const { PerspectiveCamera, OrthographicCamera, WebGPUCoordinateSystem } = await import('three/webgpu');
  const { material, U: UG } = utworzMaterialGruntu({ rodzaje });
  const teren = utworzTerenMiejsca({ material, UG, rodzaje });
  const { mesh, klatka } = teren.trawa;
  const g = mesh.geometry, plat = g.attributes.plat;
  const grunt = { siatki: new Map(), rewizja: 1 };
  const kam = new PerspectiveCamera(40, 1.6, 1, 1000);
  kam.coordinateSystem = WebGPUCoordinateSystem;
  kam.updateProjectionMatrix();
  kam.up.set(0, 0, 1);
  const widok = (x, z) => {
    kam.position.set(x, 0, z);
    kam.lookAt(x, 40, 0);
    kam.updateMatrixWorld();
    klatka(kam, grunt, false);
  };
  widok(0, 6);
  assert.equal(mesh.visible, false, 'przed lądowaniem');
  teren.wlacz(true);
  widok(0, 6);
  assert.ok(mesh.visible && g.instanceCount > 1 && g.instanceCount <= plat.count);
  const n = g.instanceCount, stan = plat.array.slice(0, n * 4), wersja = plat.version;
  widok(0, 6);
  assert.equal(plat.version, wersja);
  widok(700, 6);
  widok(700, 240);
  assert.ok(mesh.visible && g.instanceCount > 0 && g.instanceCount <= plat.count);
  widok(700, 445);
  assert.ok(mesh.visible && g.instanceCount > 0);
  widok(700, 480);
  assert.equal(mesh.visible, false);
  widok(0, 6);
  assert.equal(g.instanceCount, n);
  assert.deepEqual(plat.array.subarray(0, n * 4), stan);
  klatka(new OrthographicCamera(), grunt, false);
  assert.equal(mesh.visible, false);
  const gra = new OrthographicCamera(-420, 420, 300, -300, 1, 2000);
  gra.coordinateSystem = WebGPUCoordinateSystem;
  gra.position.set(0, 0, 1000);
  gra.updateProjectionMatrix(); gra.updateMatrixWorld();
  klatka(gra, grunt, false, { x: 0, y: 0, zoom: 1.5 });
  assert.ok(mesh.visible && g.instanceCount > 0 && g.instanceCount <= plat.count);
  klatka(gra, grunt, false, { x: 0, y: 0, zoom: 0.3 });
  assert.equal(mesh.visible, false);
  g.dispose(); mesh.material.dispose(); material.dispose();
});

test('pokrycie RGBA i pytania o punkt miasta', () => {
  const n = 64, cellM = 25, cover = new Uint8Array(n * n).fill(POKRYCIE.LAKA), height = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (x < 10) cover[y * n + x] = POKRYCIE.WODA; if (x > 50) cover[y * n + x] = POKRYCIE.LAS; height[y * n + x] = x * 2; }
  const pk = pakujPokrycie(cover, n);
  assert.equal(pk[0], 255, 'woda w R');
  assert.equal(pk[(5 * n + 60) * 4 + 1], 255, 'las w G');
  const srodek = { mx: 32 * cellM, my: 32 * cellM };
  const m = mapaWMiescie({ n, cellM, cover, height }, srodek, {});
  const w = m.co(-30 * cellM, 0);
  assert.equal(w.nazwa, 'woda'); assert.ok(w.woda);
  const l = m.co(25 * cellM, 0);
  assert.equal(l.nazwa, 'las'); assert.equal(l.las, 1);
  const s = m.co(0, 0);
  assert.equal(s.nazwa, 'łąka');
  blisko(s.stok, 2 / cellM, 1e-3, 'stok z rastra wysokości');
  assert.equal(m.co(1e6, 0).naMapie, false);
  // las strony: polana wokół cytadeli, las z mapy dalej
  const out = {};
  assert.equal(m.pokrycie(0, 0, out).las, 0, 'polana przy cytadeli');
  assert.ok(m.pokrycie(25 * cellM, 0, out).las > 0.9, 'las z mapy');
  const sr = sredniaBarwa(new Uint8Array(n * n * 4).fill(128), cover, n, 1);
  blisko(sr[0], 0.2158, 1e-3, 'średnia liniowa z sRGB 128');
  assert.match(cssPoTonach([0.3, 0.36, 0.4]), /^rgb\(\d+, \d+, \d+\)$/);
});

test('barwy nieba z planety: dzień z mgiełki i lądu, noc ciemniejsza, bez danych — wartości domyślne', async () => {
  const { koloryNiebaPlanety, barwyNieba } = await import('../dema/budowa-miasta/miejscePlanety.js');
  const C = koloryNiebaPlanety([0.66, 0.78, 0.98], [0.3, 0.6, 1.0], [0.05, 0.07, 0.04]);
  const C0 = koloryNiebaPlanety(undefined, undefined, null);
  assert.deepEqual(C0, C, 'domyślne = planeta terrańska');
  const d = barwyNieba(C, false), n = barwyNieba(C, true);
  for (const k of ['zenit', 'horyzont', 'spod']) for (let i = 0; i < 3; i++) {
    assert.ok(Number.isFinite(d[k][i]) && d[k][i] > 0, `${k} dzień`);
    assert.ok(n[k][i] < d[k][i] * 0.1, `${k} noc ciemniejsza`);
  }
  assert.ok(d.horyzont[2] > d.horyzont[0], 'horyzont z niebieskiej mgiełki');
});

// Ścieżka startu strony (pierwszy błąd pierwszego uruchomienia, 2026-12-10: `ustawNieboPlanety` czytało `ctx.niebo.U`,
// zanim strona wypełniła kontekst): funkcje kontrolera, które strona woła PRZED `miastoGotowe()` (rozgrzewka miasta,
// klatki z planetą), nie sięgają po pola kontekstu ustawiane dopiero po rozgrzewce — tylko po wczesne albo z `?.`.
test('start z orbity: funkcje wołane przed gotowością budowy nie czytają późnych pól kontekstu', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../dema/budowa-miasta/startZOrbity.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const wczesne = new Set(['renderer', 'dpr', 'kurtyna', 'zglos', 'uwaga', 'padla']);
  const cialo = (nazwa) => {
    const i = Math.max(src.indexOf(`\n  function ${nazwa}(`), src.indexOf(`\n  const ${nazwa} = `));
    assert.ok(i >= 0, `brak ${nazwa}`);
    const j = src.indexOf('\n  }', i);
    const k = src.indexOf(';\n', i);
    return src.slice(i, src.slice(i, j + 4).includes('{\n') ? j + 4 : k + 1);
  };
  for (const f of ['ustawNieboPlanety', 'krokMgly', 'przedKlatka', 'klatkaPlanety', 'rysujPlanete', 'rysujMiasto', 'rzutujZnaki', 'odswiezPanel', 'wybierz']) {
    const b = cialo(f);
    for (const m of b.matchAll(/ctx\.(\w+)(\??\.)?/g)) {
      if (wczesne.has(m[1])) continue;
      assert.ok(m[2] === '?.' || /S\.tryb === '(zejscie|ladowanie|powrot)'|S\.wyladowano|S\.miasto/.test(b), `${f}: ctx.${m[1]} bez osłony`);
    }
  }
  assert.ok(/const U = ctx\.niebo\?\.U;/.test(src), 'niebo z kontekstu tylko z ?.');
});
