// Klapy z pancerza (`src/okrety-szkielet/klapy.js`), ich zawiasy w shaderze płyt, osłony silników z ciągiem wstecznym
// (`ciagWsteczny.js`, `rewers3D.js`) i przyrządy lotu (`src/gra/planeta21/przyrzady.js`).
import './helpers/bezKarty.mjs';
import test from 'node:test';
import { DLUGI } from './helpers/dlugie.mjs';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { daneModelu } from './helpers/aiScena.mjs';
import { KLAPY, klapyModelu, otwarcieKlapy, spodPrzyGruncie } from '../src/okrety-szkielet/klapy.js';
import { REWERS, krokRewersu } from '../src/okrety-szkielet/ciagWsteczny.js';
import { wiezeModelu } from '../src/okrety-szkielet/walka/gniazda.js';
import { PartiePlyt, ZasobyPlyt } from '../src/3d/okretySzkielet/partia.js';
import { DyszeObraz, DyszeOkretu } from '../src/3d/okretySzkielet/dysze3D.js';
import { OslonySilnikow, STRUGI_WSTECZ, krawedzWylotu } from '../src/3d/okretySzkielet/rewers3D.js';
import { PLATKI, SKRZYDLA } from '../src/3d/okretySzkielet/brylyMechanizacji.js';
import { klapyOkretu, silownikiKlap, wysunHamulca } from '../src/3d/okretySzkielet/klapy3D.js';
import { HAMULEC, barwyPoszycia } from '../src/3d/okretySzkielet/brylyMechanizacji.js';
import { wartosciDrgan } from '../src/3d/okretySzkielet/drganiaTSL.js';
import { odczyty, krokSkali, utworzPrzyrzady, wysokosc } from '../src/gra/planeta21/przyrzady.js';

const GRACZE = ['supercapital-tn', 'supercapital-mars', 'jacht-tn', 'atlas', 'augusta-tn'];
const modele = new Map(await Promise.all(GRACZE.map(async k => [k, await daneModelu(k)])));

test('unosi się tylko kilka par paneli, a hamują osobne klapy w rzędach po obu burtach', DLUGI, () => {
  for (const [k, d] of modele) {
    const { klapy, panele, hamulce, zawiasy } = klapyModelu(d), M = d.M, L = d.obrys.x1 - d.obrys.x0, ruchome = new Set();
    assert.equal(klapy.length, panele.length + hamulce.length);
    assert.ok(panele.length <= 12 && panele.length % 2 === 0 && panele.length >= 6, `${k}: ${panele.length} paneli`);
    // jacht ma szklany grzbiet, więc mniej miejsca
    const jacht = k === 'jacht-tn';
    assert.ok(hamulce.length >= (jacht || k === "augusta-tn" ? 60 : 76) && hamulce.length <= 96 && hamulce.length % 2 === 0, `${k}: ${hamulce.length} hamulców`);
    // każda klapa ma bliźniaka po drugiej stronie osi kadłuba (oś leży o `com.y` od początku układu płyt)
    const y0 = -d.com[1];
    for (const lista of [panele, hamulce]) for (const q of lista) assert.ok(lista.some(b => b !== q && Math.abs(b.s[1] + q.s[1] - 2 * y0) < 0.013 * L && Math.abs(b.s[0] - q.s[0]) < 0.005 * L && Math.abs(b.s[2] - q.s[2]) < 0.02 * L), `${k}: bez pary ${q.s.map(Math.round)}`);
    assert.ok(hamulce.filter(q => q.spod).length >= 20 && hamulce.filter(q => q.n[2] > 0.6).length >= (jacht ? 10 : 30));
    for (const q of klapy) {
      assert.ok(q.kat > 0.3 && q.kat < 1.1 && Math.abs(Math.hypot(...q.os) - 1) < 1e-9);
      // wolny brzeg leży od rufy i odchodzi na zewnątrz
      assert.ok(q.m[0] > 0.5 && Math.abs(q.os[0] * q.n[0] + q.os[1] * q.n[1] + q.os[2] * q.n[2]) < 1e-9);
      assert.ok(q.o >= 0 && q.dl > 0.015 * L && q.dl < 0.11 * L);
    }
    for (const q of panele) for (const o of [q.o, ...q.z]) { assert.ok(!ruchome.has(o), 'obiekt ma jeden zawias'); ruchome.add(o); }
    for (const q of hamulce) assert.doesNotMatch(`${M.nazwa[q.o]} ${d.pj?.obiekty?.[q.o]?.obiektSceny}`, /szyba|silnik-|wizjer|napis/, `${k}: na tym klapa nie stoi`);
    // hamulce nie nachodzą na siebie ani na wieże
    for (let i = 0; i < hamulce.length; i++) for (let j = 0; j < i; j++) {
      const a = hamulce[i], b = hamulce[j], r = [0, 1, 2].map(q => a.s[q] - b.s[q]), w = (v, u) => Math.abs(v[0] * u[0] + v[1] * u[1] + v[2] * u[2]);
      if (a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] > 0.95 && w(r, a.n) < 0.02 * L) assert.ok(w(r, a.m) > 0.45 * (a.dl + b.dl) || w(r, a.os) > 0.45 * (a.szer + b.szer), `${k}: ${i} na ${j}`);
    }
    for (const v of wiezeModelu(d)) { assert.equal(zawiasy[v.o * 8 + 7], 0, `${k}: ${v.nazwa} stoi`); for (const q of hamulce) assert.ok(Math.hypot(...[0, 1, 2].map(i => q.s[i] - v.p[i])) > 0.02 * L, `${k}: klapa pod wieżą ${v.nazwa}`); }
    for (let o = 0; o < M.n; o++) assert.equal(zawiasy[o * 8 + 7] > 0, ruchome.has(o));
    assert.ok(zawiasy.every(Number.isFinite));
  }
});

test('otwarcie idzie falą od dziobu do rufy, a przy ziemi spód się chowa', () => {
  assert.equal(otwarcieKlapy(0, 0), 0); assert.equal(otwarcieKlapy(1, 0), 1); assert.equal(otwarcieKlapy(1, 1), 1);
  assert.ok(otwarcieKlapy(0.4, 0) > 0.7 && otwarcieKlapy(0.4, 1) === 0);
  for (let k = 0, p = 0; k <= 1; k += 0.05) { const x = otwarcieKlapy(k, 0.5); assert.ok(x >= p); p = x; }
  assert.ok(spodPrzyGruncie(30) === 0 && spodPrzyGruncie(1000) === 1);
});

test('klapa ma barwę widocznej blachy, nie złotej krawędzi ani czarnego szwu', () => {
  for (const [k, d] of modele) {
    const { hamulce } = klapyModelu(d), barwy = barwyPoszycia(d, hamulce);
    assert.ok(barwy.length === hamulce.length && barwy.every(b => b.length === 3 && b.every(v => v >= 0 && v <= 1.001)));
    if (k !== 'supercapital-tn') continue;
    assert.ok(barwy.every(b => b[0] - b[2] < 0.3), 'Aquila: żadna klapa nie jest złota');
    assert.ok(barwy.filter(b => b[1] < 0.03).length <= 4, 'Aquila: prawie wszystkie w odcieniach kości');
  }
});

test('hamulec wychodzi z wnęki, wychyla wolny brzeg na zewnątrz i chowa się pod poszycie; siłowniki trafiają w klapy', () => {
  for (const [k, d] of modele) {
    const g = new THREE.Group(), uklad = klapyModelu(d), S = silownikiKlap(uklad), H = HAMULEC;
    const K = klapyOkretu({ warmup: { add() {} } }, g, { envMapNowy: null, obrotOtoczenia: new THREE.Euler() }, d, new THREE.MeshBasicMaterial());
    const [tul, tlo, plyty, wneki] = g.children, stan = { stan: new Uint8Array(d.M.n), wolne: [] }, m = new THREE.Matrix4(), v = (...a) => new THREE.Vector3(...a);
    const zapis = {}, obraz = { okret: { stan }, partie: { przygotujKlapy() {}, ustawKlapy(a, b) { zapis.k = a; zapis.s = b; } }, odslonPodKlapami(l) { zapis.panele = l.length; } };
    let t = 0;
    const lec = (n, s, zarzy) => { for (let i = 0; i < n; i++) { t += 1 / 60; K.ustaw(s, t, obraz, zarzy); } };
    lec(5, { klapy: 0, zapas: 900, q: 9000, zar: 0 });
    assert.ok(g.children.every(q => !q.visible), 'zamknięte się nie rysują');
    lec(240, { klapy: 1, zapas: 900, q: 9000, zar: 1 });
    assert.ok(zapis.k === 1 && zapis.s === 1 && zapis.panele === uklad.panele.length && plyty.visible && plyty.castShadow && K.zar.value > 0.95);
    uklad.hamulce.forEach((q, i) => {
      plyty.getMatrixAt(i, m);
      assert.ok(m.determinant() > 0);
      const n = v(...q.n), nad = p => p.sub(v(...q.s)).dot(n), brzeg = nad(v(-H.dl, 0, 0).applyMatrix4(m)), zawias = nad(v(0, 0, 0).applyMatrix4(m));
      assert.ok(brzeg > 0.75 * q.dl && zawias > 0 && zawias < 0.2 * q.dl, `${k} ${i}: brzeg ${brzeg.toFixed(1)}, zawias ${zawias.toFixed(1)} z ${q.dl.toFixed(0)}`);
      wneki.getMatrixAt(i, m);
      assert.ok(m.determinant() > 0 && nad(v(0, 0, 4.6).applyMatrix4(m)) > 0);
    });
    // koniec tłoczyska leży na klapie
    S.forEach((q, i) => {
      if (q.k.panel || i % 9) return;
      tlo.getMatrixAt(i, m);
      const kon = v(1, 0, 0).applyMatrix4(m);
      plyty.getMatrixAt(uklad.hamulce.indexOf(q.k), m);
      const lok = kon.applyMatrix4(m.clone().invert());
      assert.ok(Math.abs(lok.x - H.silownik.klapa[0]) < 0.01 && Math.abs(Math.abs(lok.y) - H.silownik.y) < 0.01 && Math.abs(lok.z - H.silownik.klapa[1]) < 0.01, `${k}: ${lok.toArray()}`);
    });
    // dawny ogień z F2 gasi żar klap, a po powrocie widać prawdziwą temperaturę
    lec(1, { klapy: 1, zapas: 900, q: 9000, zar: 1 }, false); assert.equal(K.zar.value, 0);
    lec(1, { klapy: 1, zapas: 900, q: 9000, zar: 1 }); assert.ok(K.zar.value > 0.95);
    // przy ziemi spód zamknięty, oderwana płyta zabiera klapę ze sobą
    lec(200, { klapy: 1, zapas: 20, q: 9000, zar: 0 });
    const spod = uklad.hamulce.findIndex(q => q.spod), gora = uklad.hamulce.findIndex(q => !q.spod);
    plyty.getMatrixAt(spod, m); assert.equal(m.elements[0] ** 2 + m.elements[1] ** 2 + m.elements[2] ** 2, 0);
    stan.stan[uklad.hamulce[gora].o] = 1; stan.wolne.push(uklad.hamulce[gora].o);
    lec(1, { klapy: 1, zapas: 20, q: 9000, zar: 0 });
    plyty.getMatrixAt(gora, m); assert.equal(m.elements[0] ** 2 + m.elements[1] ** 2 + m.elements[2] ** 2, 0);
    lec(300, { klapy: 0, zapas: 20, q: 9000, zar: 0 });
    assert.ok(g.children.every(q => !q.visible) && K.zar.value > 0.1 && K.zar.value < 0.4, 'stygnie wolno, jak kadłub');
  }
  assert.ok(wysunHamulca(0) === 0 && wysunHamulca(0.2) === 1 && wysunHamulca(1) === 1);
});

test('shader płyt czyta zawiasy tylko w grze, pula czyści się po okręcie', () => {
  const g = new THREE.BoxGeometry(8, 6, 1), n = g.attributes.position.count, b4 = () => new Uint8Array(4 * n);
  const d = { klucz: 'test', obrys: { x0: -4, x1: 4, y0: -3, y1: 3, z0: -1, z1: 1 }, M: { n: 1, nazwa: ['plyta__x'], rozmiar: [10], srodek: new Float32Array(3) }, glb: { partie: [{ material: { name: 'stal' },
    pos: g.attributes.position.array, nor: g.attributes.normal.array, idx: g.index.array, obj: new Float32Array(n), col: b4(), skinA: b4(), skinB: b4() }] } };
  const kod = nowyWyglad => {
    const z = new ZasobyPlyt({ obiekty: 16, wektoryPbr: 16, nowyWyglad }), P = new PartiePlyt(z, d, wartosciDrgan(), null, { faza: false, naprawa: false });
    const r = new THREE.WebGPURenderer({ canvas: { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => null } });
    r.hasFeature = () => false;
    const b = r.backend.createNodeBuilder(P.siatki[0], r);
    b.material = b.context.material = P.siatki[0].material; b.camera = new THREE.PerspectiveCamera(); b.scene = new THREE.Scene();
    b.build();
    return { vs: b.vertexShader, z, P };
  };
  const gra = kod(true), demo = kod(false);
  assert.match(gra.vs, /zawiasyPlyt/);
  assert.doesNotMatch(demo.vs, /zawiasyPlyt/, 'dema mają shader jak dotąd');
  assert.ok((gra.vs.match(/var<storage/g) || []).length <= 8);
  const { z, P } = gra;
  P.ustawKlapy(1);
  assert.equal(P.u.klapy.value.x, 0, 'bez zawiasów nic się nie rusza');
  z.atrZaw.array.fill(1, P.baza * 8, P.baza * 8 + 8); P.zapasKlap = 5;
  P.ustawKlapy(0.6, 0.2);
  assert.deepEqual(P.u.klapy.value.toArray().map(v => +v.toFixed(3)), [0.6, 0.2]);
  P.zwolnij();
  assert.ok(z.atrZaw.array.every(v => v === 0));
});

test('osłony zamykają się przed ciągiem wstecznym, działają też w próżni, a wynik nie zależy od kroku', () => {
  const lot = () => ({ vx: 300, vy: 0, vz: 0, rewers: 0, ciagWstecz: 0, ciagGlowny: 0, ciag: 1, hamulec: true, wsteczny: false, naped: { brakeAccel: 200 } });
  const s = lot();
  for (let i = 0; i < 20; i++) krokRewersu(s, 1 / 60, true);
  assert.ok(s.rewers > 0.3 && s.ciagWstecz === 0 && s.vx === 300);
  for (let i = 0; i < 60; i++) krokRewersu(s, 1 / 60, true);
  assert.ok(s.rewers === 1 && s.ciagWstecz === 1 && s.vx === 300, 'w próżni hamulec zostaje z tabeli lotu');
  s.hamulec = false;
  for (let i = 0; i < Math.ceil(REWERS.otwiera * 60) + 1; i++) krokRewersu(s, 1 / 60, true);
  assert.ok(s.rewers === 0 && s.ciagWstecz === 0);
  // Przy planecie `krokLotu` hamuje pełną siłą, a ten krok oddaje nadwyżkę: hamowanie narasta z domknięciem silników.
  const nad = (hz, sekundy) => {
    const q = lot(), a = { reczny: true, naGruncie: false, rozbity: false };
    let maks = 0, przed = q.vx;
    for (let i = 0; i < sekundy * hz; i++) { const v0 = q.vx; q.vx -= 200 / hz; krokRewersu(q, 1 / hz, true, { stan: a }); assert.ok(q.vx <= v0, 'nie rozpędza'); maks = Math.max(maks, (v0 - q.vx) * hz); przed = v0; }
    return { v: q.vx, teraz: (przed - q.vx) * hz, maks };
  };
  assert.ok(nad(60, 0.1).teraz < 70 && Math.abs(nad(60, 1.2).teraz - 150) < 1 && nad(60, 1.2).maks < 151);
  assert.ok(Math.abs(nad(60, 1.2).v - nad(120, 1.2).v) < 2);
});

test('płatki wychodzą z prawdziwej gardzieli i domykają wylot, gaz idzie do przodu i na boki', () => {
  for (const [k, d] of modele) {
    const okret = { d, stan: { M: d.M } }, D = new DyszeOkretu(okret, {}, {});
    const O = new OslonySilnikow({ envMap: null, obrotOtoczenia: new THREE.Euler() }, d);
    O.poczatek(0, 0, 0, 1, 0);
    for (let i = 1; i < 60; i++) O.poczatek(0, 0, 0, 1, i / 60);
    assert.equal(O.k, 1);
    const m = new THREE.Matrix4(), w = new Float64Array(7);
    for (const n of D.glowne) {
      const { x, r } = krawedzWylotu(d, n), i0 = O.n * PLATKI.ile, prop = n.proporcja || 1, dl = prop > 1 ? SKRZYDLA.dl : PLATKI.dl;
      assert.ok(x > -0.1 * n.r && x < 4 * n.r && r >= 0.9 * n.r && r < 1.75 * n.r, `${k}: krawędź ${x.toFixed(1)}, ${r.toFixed(1)} przy ${n.r.toFixed(1)}`);
      assert.ok(O.dodaj(n, n.p, n.d, [0, 0, 1]));
      for (let j = 0; j < PLATKI.ile; j++) {
        O.platki.getMatrixAt(i0 + j, m);
        const z = new THREE.Vector3(0, 0, 0).applyMatrix4(m), c = new THREE.Vector3(dl, 0, 0).applyMatrix4(m);
        assert.ok(m.determinant() > 0);
        assert.ok(z.x < n.p[0] - x, 'zawias za krawędzią wylotu');
        if (prop > 1) {
          assert.ok(Math.abs(c.y - n.p[1]) < 0.05 * n.r && Math.abs(c.z - z.z) < 1e-3, 'skrzydła spotykają się w osi szczeliny');
          continue;
        }
        assert.ok(Math.hypot(c.y - n.p[1], c.z - n.p[2]) < 0.12 * r, 'czubki schodzą się w osi');
        assert.ok(Math.hypot(z.y - n.p[1], z.z - n.p[2]) < r, 'pierścień mieści się w gardzieli');
      }
      if (prop > 1) {
        // Szczelina jest prostokątem: domknięta osłona zakrywa ją od rogu do rogu i nie wystaje poza obudowę.
        const pudlo = new THREE.Box3(), b = new THREE.Box3();
        for (const [siatka, od, ile] of [[O.pierscienie, O.n - 1, 1], [O.platki, i0, PLATKI.ile]]) {
          siatka.geometry.computeBoundingBox();
          for (let j = od; j < od + ile; j++) { siatka.getMatrixAt(j, m); pudlo.union(b.copy(siatka.geometry.boundingBox).applyMatrix4(m)); }
        }
        for (const [os, p, pol] of [['y', n.p[1], n.r], ['z', n.p[2], n.r * prop]]) for (const s of [pudlo.max[os] - p, p - pudlo.min[os]]) assert.ok(s < pol && s > 0.84 * pol, `${k} ${os}: ${s} z ${pol}`);
      }
      for (let j = 0; j < STRUGI_WSTECZ.ile; j++) {
        O.struga(j, w);
        assert.ok(w[3] > 0.4 && Math.abs(Math.hypot(w[3], w[4], w[5]) - 1) < 1e-6);
        assert.ok(w[4] * (w[1] - n.p[1]) + w[5] * (w[2] - n.p[2]) > 0, 'na zewnątrz');
      }
    }
    O.koniec();
    assert.equal(O.platki.count, D.glowne.length * PLATKI.ile);
    O.poczatek(0, 0, 0, 0, 2); O.k = 0;
    assert.equal(O.dodaj(D.glowne[0], D.glowne[0].p, D.glowne[0].d, [0, 0, 1]), false, 'otwarty silnik nie ma osłon w kadrze');
  }
});

test('domknięte osłony gaszą strugę do tyłu i zapalają wieniec do przodu', () => {
  const d = modele.get('supercapital-tn'), n = d.M.n, poza = new Float32Array(n * 48);
  for (let o = 0; o < n; o++) poza[o * 48] = poza[o * 48 + 5] = poza[o * 48 + 10] = 1;
  const okret = { d, stan: { M: d.M, stan: new Uint8Array(n), poza } }, D = new DyszeOkretu(okret, {}, { dym: 0, blysk: 0, struga: 1, sterowanie: true }), B = new DyszeObraz(112);
  D.oslony = new OslonySilnikow({ envMap: null, obrotOtoczenia: new THREE.Euler() }, d);
  const rama = { pos: [0, 0, 0], R: [1, 0, 0, 0, 1, 0, 0, 0, 1] };
  const klatki = (ster, ile, t0) => { for (let i = 0; i < ile; i++) { D.steruj(ster, 1 / 60); B.poczatek(); D.oslony.poczatek(0, 0, 0, D.rewers, t0 + i / 60); B.dodaj(D, rama, t0 + i / 60); D.oslony.koniec(); B.koniec(); } };
  const doTylu = () => { let s = 0; for (let i = 0; i < B.n; i++) if (B.dane[i * 28 + 4] < -0.9) s = Math.max(s, B.dane[i * 28 + 8]); return s; }, doPrzodu = () => { let s = 0; for (let i = 0; i < B.n; i++) if (B.dane[i * 28 + 4] > 0.4) s++; return s; };
  klatki({ glowny: 1 }, 60, 0);
  assert.ok(doTylu() > 0.9 && doPrzodu() === 0 && !D.oslony.platki.visible);
  klatki({ glowny: 0, rewers: 1, wstecz: 1 }, 90, 1);
  assert.ok(doTylu() < 0.01 && doPrzodu() === D.glowne.length * STRUGI_WSTECZ.ile && D.oslony.platki.visible);
  assert.ok(B.dane.every(Number.isFinite));
  klatki({ glowny: 1, rewers: 0, wstecz: 0 }, 90, 3);
  assert.ok(doTylu() > 0.9 && doPrzodu() === 0 && !D.oslony.platki.visible);
});

test('przyrządy: kąty względem gruntu, wysokość nad terenem i rysunek w każdym stanie lotu', () => {
  const D = Math.PI / 180, s = { h: 6759, nad: 940, zapas: 776, predkosc: 507, mach: 1.6, vz: -35, kat: 4 * D, przechyl: 6 * D, stokX: 12 * D, stokY: 9 * D };
  const o = odczyty(s);
  assert.ok(Math.abs(o.grunt.wzgledem.kat + 8) < 1e-9 && Math.abs(o.grunt.wzgledem.przechyl + 3) < 1e-9 && o.przeswit === 776);
  assert.equal(odczyty({ ...s, woda: true }).grunt, null);
  assert.equal(odczyty({ ...s, nad: 90000, zapas: 89000 }).przeswit, null);
  assert.equal(odczyty({ ...s, gaz: true }).przeswit, null);
  assert.equal(odczyty(s, 3800).h, 2959);
  assert.deepEqual([wysokosc(776.4), wysokosc(41200), wysokosc(155859), wysokosc(-21800)], ['776 m', '41,20 km', '155,9 km', '−21,80 km']);
  assert.deepEqual([krokSkali(1000, 5), krokSkali(90, 5), krokSkali(40000, 5)], [200, 20, 10000]);
  const napisy = [], g = new Proxy({}, { get: (c, k) => k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k in c ? c[k] : (...a) => { if (k === 'fillText') napisy.push(a[0]); for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), String(k)); }, set: (c, k, v) => { c[k] = v; return true; } });
  const p = utworzPrzyrzady();
  let t = 0;
  for (const q of [s, { ...s, przechyl: Math.PI, kat: -1.3 }, { ...s, h: 0, nad: 60, zapas: 0, predkosc: 0, vz: 0 }, { ...s, gaz: true, h: -2e4 }, { ...s, h: 3e5, nad: 3e5, zapas: 3e5 }])
    for (let i = 0; i < 30; i++) { t += 1 / 60; p.rysuj(g, q, t); }
  assert.ok(napisy.some(n => n.startsWith('do gruntu')) && napisy.includes('grunt 776 m') && !napisy.some(n => /NaN|undefined/.test(n)));
});
