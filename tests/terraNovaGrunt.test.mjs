// node --test tests/terraNovaGrunt.test.mjs
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three/webgpu';
import { Fn, float, normalLocal, uniform, uv, vec2, vec3, vec4 } from 'three/tsl';
import { GRUNT as G, utworzGrunt } from '../src/3d/haloRing/terraNova/grunt.js';
import { nawierzchnia } from '../src/3d/haloRing/terraNova/gruntMaterial.js';
import { zajetosc } from '../src/3d/haloRing/terraNova/plan.js';
import katalog from '../src/3d/haloRing/terraNova/katalog.json' with { type: 'json' };

function obraz(obiekt, teren = () => 6, wolne = () => true) {
  const bryly = [];
  const dodaj = utworzGrunt({ teren, wolne, katalog,
    bryla(s, t, z, kat, dl, gl, wys, dz, typ, kolor, minPx, k1, k2) {
      assert.ok([...arguments].every(Number.isFinite));
      assert.ok(dl > 0 && gl > 0 && wys > 0 && typ >= 0 && typ <= 255);
      assert.ok(dl > Math.abs(k1 - k2) * gl / 2, 'wewnętrzna krawędź łuku ma dodatnią długość');
      bryly.push({ s, t, z, kat, dl, gl, wys, dz, typ, kolor, minPx, k1, k2 });
    } });
  dodaj(obiekt);
  return bryly;
}

const blisko = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) <= tol, `${a} a ${b}`);
const podloga = { s: 740, t: 70, kat: 0.45, h: 12, dol: 6, dl: 90, gl: 48 };
const droga = {
  typ: 'droga', klasa: 'aleja', szer: 42, s: 25, t: 110,
  s1: 0, t1: 110, s2: 50, t2: 110, a1: Math.PI / 2, a2: Math.PI / 2,
  h1: 17, h2: 23, dol: 6, most: false, filar: false, drzewa: false
};

test('Terra Nova: każdy model ma własny cokół do rzędnej gruntu oraz podjazd –y do chodnika', () => {
  for (let model = 0; model < katalog.length; model++) {
    const o = { ...podloga, typ: 'dom', model, strefa: 'centrum', wjazd: 5, hWjazdu: 11 };
    const [f, pod] = obraz(o);
    assert.equal(f.typ, G.fundament);
    assert.equal(f.kat, o.kat);
    assert.ok(f.z < o.dol);
    blisko(f.z + f.wys, o.h);
    const m = katalog[model];
    assert.ok(f.dl >= m.dl && f.gl >= m.gl && f.dl <= m.dl + 4 && f.gl <= m.gl + 4);
    blisko(pod.z + pod.wys - pod.dz / 2, o.h);
    blisko(pod.z + pod.wys + pod.dz / 2, o.hWjazdu);
    const d = m.gl / 2 + o.wjazd;
    blisko(pod.s + Math.cos(pod.kat) * pod.dl / 2, o.s + d * Math.sin(o.kat));
    blisko(pod.t + Math.sin(pod.kat) * pod.dl / 2, o.t - d * Math.cos(o.kat));
  }
});

test('Terra Nova: na stromej działce winda łączy poziom chodnika i poziom wejścia', () => {
  for (const hWjazdu of [7, 25]) {
    const o = { ...podloga, typ: 'dom', model: 0, strefa: 'centrum', wjazd: 5, hWjazdu };
    const elementy = obraz(o);
    const spoczniki = elementy.filter(b => b.typ === G.plac);
    assert.ok(elementy.some(b => b.typ === G.szklo));
    assert.equal(spoczniki.length, 2);
    blisko(spoczniki[0].z + spoczniki[0].wys, Math.min(o.h, hWjazdu));
    blisko(spoczniki[1].z + spoczniki[1].wys, Math.max(o.h, hWjazdu));
  }
});

test('Terra Nova: Forum Aurelii ma trzy korony, najwyższą 218 m nad placem, mieści się na działce', () => {
  const o = { ...podloga, typ: 'plac', dl: 98, gl: 86, kat: 0, forum: true };
  const czesci = obraz(o);
  const wysokosci = czesci.filter(b => b.typ === G.lampa && b.wys === 7).map(b => b.z + b.wys - o.h);
  assert.deepEqual(wysokosci, [218, 190, 162]);
  assert.ok(czesci.some(b => b.typ === G.forum && b.minPx === 0));
  assert.ok(czesci.filter(b => b.minPx === 0).length < 160, 'sylwetka bez kosztu wyposażenia tarasów');
  assert.ok(czesci.length < 600, 'jedyny gmach wraz z wykuszami i ogrodami w zbliżeniu');
  assert.ok(czesci.some(b => b.typ === G.drzewo && b.z > o.h + 100 && b.minPx >= 3));
  for (const b of czesci) {
    const c = Math.abs(Math.cos(b.kat)), s = Math.abs(Math.sin(b.kat));
    assert.ok(Math.abs(b.s - o.s) + (b.dl * c + b.gl * s) / 2 <= o.dl / 2);
    assert.ok(Math.abs(b.t - o.t) + (b.gl * c + b.dl * s) / 2 <= o.gl / 2);
  }
  assert.ok(!obraz({ ...o, forum: false }).some(b => b.typ === G.forum));
});

test('Terra Nova: nasadzenia Forum omijają ulice i działki, nie zmieniają dalekiej sylwetki', () => {
  const o = { ...podloga, typ: 'plac', dl: 98, gl: 86, kat: 0, forum: true };
  const ulica = { ...droga, s: o.s, t: 145, s1: o.s - 150, t1: 145, s2: o.s + 150, t2: 145 };
  const chodnik = { ...droga, s: o.s + 84, t: o.t, s1: o.s + 49, s2: o.s + 119,
    t1: o.t, t2: o.t, klasa: 'nabrzeze', szer: 8, chodnik: true, h1: 8, h2: 8 };
  const m = katalog[0], dom = { ...o, typ: 'dom', s: o.s - 120, model: 0, forum: false, h: 8 };
  const dodatki = [];
  const indeks = zajetosc(5000, 1000);
  indeks.dodaj(o.s, o.t, 1, 0, 51, 45);
  indeks.dodaj(dom.s, dom.t, 1, 0, m.dl / 2 + 2, m.gl / 2 + 2);
  indeks.dodaj(chodnik.s, chodnik.t, 1, 0, 35, 5);
  for (const k of [-1, 1]) indeks.dodaj(ulica.s + k * 75, ulica.t, 1, 0, 75, 21);
  const g = utworzGrunt({ L: 5000, katalog, teren: () => 6, wolne: (s, t) => t > 0,
    bryla(s, t, z, kat, dl, gl, wys, dz, typ, kolor, minPx) { dodatki.push({ s, t, typ, minPx }); } });
  for (const p of [o, ulica, chodnik, dom]) g(p);
  dodatki.length = 0;
  g.zamknij(indeks);
  assert.ok(dodatki.some(b => b.typ === G.lampa));
  assert.ok(dodatki.some(b => b.typ === G.drzewo));
  for (const b of dodatki) {
    assert.ok(b.minPx >= 3 && b.t > 0);
    assert.ok(Math.abs(b.s - o.s) > 49 || Math.abs(b.t - o.t) > 43);
    assert.ok(Math.abs(b.s - ulica.s) > 150 || Math.abs(b.t - ulica.t) > 21);
    assert.ok(Math.abs(b.s - dom.s) > m.dl / 2 || Math.abs(b.t - dom.t) > m.gl / 2);
    assert.ok(Math.abs(b.s - chodnik.s) > 35 || Math.abs(b.t - chodnik.t) > 4);
  }
});

test('Terra Nova: dwa tarasy łączy alejka przez szew ringu, o ile po drodze nie ma przeszkody', () => {
  const model = { dl: 22, gl: 23 };
  function wykonaj(blokada) {
    const indeks = zajetosc(1000, 1200);
    const wynik = [];
    const grunt = utworzGrunt({ L: 1000, katalog: [model], teren: () => 6, wolne: () => true,
      bryla(s, t, z, kat, dl, gl, wys, dz, typ) { if (typ === G.plac) wynik.push({ s, t, dl, gl, h: z + wys, dz }); } });
    grunt({ ...podloga, typ: 'plac', s: 500, t: 500, kat: 0, dl: 98, gl: 86, forum: true });
    for (const s of [980, 20]) {
      indeks.dodaj(s, 500, 1, 0, model.dl / 2 + 2, model.gl / 2 + 2);
      grunt({ ...podloga, typ: 'dom', s, t: 500, kat: 0, model: 0, h: s === 980 ? 8 : 9, strefa: 'centrum' });
    }
    if (blokada) indeks.dodaj(0, 523, 1, 0, 3, 10);
    wynik.length = 0;
    grunt.zamknij(indeks);
    return wynik;
  }
  const wolny = wykonaj(false);
  const mostek = wolny.find(p => p.s === 0);
  assert.ok(mostek && mostek.dl > 24 && mostek.dl < 40 && mostek.gl < 4);
  blisko(Math.abs(mostek.dz), 1);
  assert.ok(!wykonaj(true).some(p => p.s === 0));
  for (const s of [980, 20]) {
    const [dojscie, taras] = wolny.filter(p => p.s === s);
    const tylCokolu = 500 + model.gl / 2 + 1.3;
    assert.ok(dojscie.t - dojscie.gl / 2 <= tylCokolu);
    assert.ok(dojscie.t + dojscie.gl / 2 >= taras.t - taras.gl / 2);
    assert.ok(taras.gl > 10 && taras.dl > 15);
  }
});

test('Terra Nova: aleja boczna małego parku domyka się na obu końcach, dojście sięga chodnika', () => {
  const o = { ...podloga, typ: 'park', dl: 40, gl: 26, kat: 0, h: 8, wjazd: 5, hWjazdu: 8 };
  const czesci = obraz(o), sciezki = czesci.filter(p => p.typ === G.plac);
  const poziome = sciezki.filter(p => p.dl > 16);
  const pionowe = sciezki.filter(p => p.gl > 8);
  assert.equal(poziome.length, 2);
  assert.equal(pionowe.length, 2);
  for (const p of poziome) for (const q of pionowe) {
    blisko(Math.abs(p.t - q.t), (p.gl + q.gl) / 2);
    blisko(Math.abs(p.s - q.s), (p.dl - q.dl) / 2);
  }
  const dojscia = sciezki.filter(p => p.kat === -Math.PI / 2).sort((a, b) => a.t - b.t);
  assert.equal(dojscia.length, 2);
  blisko(dojscia[0].t - dojscia[0].dl / 2, o.t - o.gl / 2 - o.wjazd);
  blisko(dojscia[0].t + dojscia[0].dl / 2, dojscia[1].t - dojscia[1].dl / 2);
  blisko(dojscia[1].t + dojscia[1].dl / 2, poziome[0].t - poziome[0].gl / 2);
  assert.ok(czesci.some(p => p.typ === G.drzewo && p.s === o.s && p.t === o.t));
});

test('Terra Nova: skos pomostu zamyka oba brzegi na załamaniu, zachowuje spadek i szerokość', () => {
  const a = 0.54;
  const luk = { ...droga, most: true, a2: Math.PI / 2 + a / 2 };
  const [lewy] = obraz(luk);
  const [prawy] = obraz({ ...luk, s1: luk.s2, t1: luk.t2,
    s: luk.s2 + 25 * Math.cos(a), t: luk.t2 + 25 * Math.sin(a),
    s2: luk.s2 + 50 * Math.cos(a), t2: luk.t2 + 50 * Math.sin(a),
    a1: luk.a2, a2: Math.PI / 2 + a, h1: luk.h2, h2: luk.h2 + 3 });
  blisko(lewy.z + lewy.wys - lewy.dz / 2, luk.h1);
  blisko(lewy.z + lewy.wys + lewy.dz / 2, prawy.z + prawy.wys - prawy.dz / 2);
  for (const y of [-21, 21]) {
    const x = prawy.k1 * y - prawy.dl / 2;
    blisko(lewy.s + lewy.dl / 2 + lewy.k2 * y, prawy.s + x * Math.cos(a) - y * Math.sin(a), 0.2);
    blisko(lewy.t + y, prawy.t + x * Math.sin(a) + y * Math.cos(a), 0.2);
  }
  obraz({ ...luk, s2: 1, s: 0.5, a1: 0.1, a2: Math.PI - 0.1 });
});

test('Terra Nova: odcinek bez zgody na filar pozostawia wolny prześwit, wlot bez barier', () => {
  const most = { ...droga, most: true, klasa: 'autostrada', zeroBariery: true };
  const sam = obraz(most);
  assert.equal(sam.length, 1);
  assert.equal(sam[0].typ, G.autostrada);
  const podparty = obraz({ ...most, filar: true }, () => -3);
  assert.ok(podparty.some(b => b.z < -3 && b.z + b.wys >= sam[0].z));
  const [ulica] = obraz({ ...droga, skrzyzowanie1: 13, skrzyzowanie2: 21 });
  assert.equal(ulica.typ & 15, G.aleja);
  assert.equal(ulica.typ >> 4 & 3, 2);
  assert.equal(ulica.typ >> 6, 3);
});

test('Terra Nova: obie strony nabrzeża mają wolną promenadę i światła od wody', () => {
  for (const woda of [1, -1]) {
    const pomost = obraz({ ...droga, klasa: 'nabrzeze', szer: 8, woda, drzewa: 2 });
    assert.equal(pomost[0].typ, G.nabrzeze);
    const lampy = pomost.filter(b => b.typ === G.lampa);
    const drzewa = pomost.filter(b => b.typ === G.drzewo);
    assert.ok(lampy.length && drzewa.length);
    for (const b of lampy) assert.ok((b.t - droga.t) * woda > 2);
    for (const b of drzewa) assert.ok((b.t - droga.t) * woda < -2);
  }
});

test('Terra Nova: zieleń omija wodę i rezerwacje, kolej i place mają światła, park zachowuje teren', () => {
  const las = { ...podloga, typ: 'las' };
  const drzewa = obraz(las, (s, t) => t > 70 ? -20 : 6, s => s < 740);
  assert.ok(drzewa.length > 0);
  for (const d of drzewa) assert.ok(d.typ === G.drzewo && d.s < 740 && d.t <= 70 && d.wys >= 8 && d.wys <= 22);
  const park = obraz({ ...podloga, typ: 'park' });
  assert.ok(park.every(b => b.dl * b.gl < podloga.dl * podloga.gl / 2));
  for (const typ of ['stacja', 'plac']) {
    const o = { ...podloga, typ, dz: 3, gl: 30 };
    const czesci = obraz(o);
    assert.deepEqual(czesci, obraz(o));
    assert.ok(czesci.some(b => b.typ === G.lampa));
    assert.ok(czesci.some(b => b.typ === G.szklo));
  }
});

test('Terra Nova: wspólny fragment gruntu liczy ślad piksela przed wyborem klasy', () => {
  // NodeBuilder r183, tylko generowanie WGSL. Bez urządzenia i bez init.
  const canvas = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, getContext() { return null; } };
  const renderer = new THREE.WebGPURenderer({ canvas });
  const m = new THREE.NodeMaterial();
  m.fragmentNode = Fn(() => {
    const p = nawierzchnia({ xy: uv().sub(0.5).mul(42), z: uv().y.mul(14), rozmiar: vec2(42), normalna: normalLocal,
      typ: uniform(G.autostrada), kolor: vec3(0.25), noc: uniform(0.9), ziarno: float(0.8) });
    return vec4(p.albedo.add(p.emisja), 1);
  })();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), m);
  const b = renderer.backend.createNodeBuilder(mesh, renderer);
  b.material = m;
  b.scene = new THREE.Scene();
  b.camera = new THREE.PerspectiveCamera();
  b.context.material = m;
  b.build();
  const kod = b.fragmentShader;
  assert.match(kod, /fwidth\(/);
  assert.ok(kod.lastIndexOf('fwidth(') < kod.indexOf('if ('));
  assert.doesNotMatch(kod, /NaN|undefined|pow\(/);
});
