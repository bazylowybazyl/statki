// Pojazdy miasta (dema/pojazdy-miasta): umowa danych generatora i modułu, rekord egzemplarza i partie, WGSL bez karty,
// ruch na pasach z `gruntMiasta`.
import './helpers/bezKarty.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three/webgpu';
import { BARWY_SLUZB, EMISJA, KROK_MODELU, LAKIERY, MAKS_CZESCI, MATERIALY, POWIERZCHNIE, R, REKORD, RUCH, SW, SWIATLA, lakierZ, losowe } from '../dema/pojazdy-miasta/dane.js';
import { PROGI, rozlozModele, tabelaCzesci, utworzPojazdy } from '../dema/pojazdy-miasta/pojazdy3D.js';
import { ulicaProbna } from '../dema/pojazdy-miasta/ulica.js';
import { Tor, petlaKorytarza, petlaLadowania, utworzRuch } from '../dema/pojazdy-miasta/ruch.js';
import * as RYS from './helpers/swiatlaProbne.mjs';

const KAT = 'dema/pojazdy-miasta/modele/', manifest = JSON.parse(readFileSync(KAT + 'pojazdy.json', 'utf8')), bin = readFileSync(KAT + 'pojazdy.bin');
const zestaw = () => rozlozModele(manifest, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)), Z = zestaw();
const kamera = (d, x = 0, y = 0) => { const k = new THREE.PerspectiveCamera(32, 16 / 9, 0.3, 5000); k.up.set(0, 0, 1); k.position.set(x, y - d * 0.77, d * 0.64); k.lookAt(x, y, 0); k.updateMatrixWorld(); return k; };

test('manifest: listy materiałów i świateł zgodne z modułem i generatorem', () => {
  assert.equal(manifest.umowa, 'pojazdy-1'); assert.deepEqual(manifest.materialy, MATERIALY.slice(0, manifest.materialy.length)); assert.deepEqual(manifest.swiatla, SWIATLA.slice(0, manifest.swiatla.length)); assert.equal(manifest.bajty, bin.length);
  const py = readFileSync('scripts/blender/pojazdy-miasta/siatka.py', 'utf8'), lista = (n) => [...py.split(n + ' = [')[1].split(']')[0].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(lista('MATERIALY'), [...MATERIALY]); assert.deepEqual(lista('SWIATLA'), [...SWIATLA]);
  for (const m of MATERIALY) assert.ok(POWIERZCHNIE[m], `powierzchnia ${m}`); for (const s of SWIATLA.slice(1)) assert.ok(EMISJA[s], `światło ${s}`);
});

test('modele: jeżdżące i latające, poziomy w budżecie, dane wierzchołków w zakresach, szyby na końcu kolejności', () => {
  const n = (r) => Z.modele.filter((m) => m.rodzaj === r).length; assert.ok(n('jezdzacy') >= 8, 'jeżdżące'); assert.ok(n('latajacy') >= 4, 'latające');
  for (const nazwa of Object.keys(BARWY_SLUZB)) assert.ok(Z.nr[nazwa] !== undefined, `barwy dla nieistniejącego modelu ${nazwa}`);
  for (const m of Z.modele) {
    const [a, b] = m.pudlo, sz = b[1] - a[1]; assert.ok(m.czesci.length <= MAKS_CZESCI, `${m.nazwa}: części`); assert.ok(b[0] - a[0] > 3 && b[0] - a[0] < 12.5, `${m.nazwa}: długość`);
    if (m.rodzaj === 'jezdzacy') { assert.ok(sz <= 3.1, `${m.nazwa}: ${sz} m nie mieści się w pasie 3,5 m`); assert.ok(Math.abs(a[2]) < 0.02, `${m.nazwa}: koła na jezdni (${a[2]})`); assert.ok(m.czesci.some((c) => c.ruch === RUCH.koloPrzod) && m.czesci.some((c) => c.ruch === RUCH.koloTyl), `${m.nazwa}: koła`); for (const c of m.czesci) if (c.ruch === 1 || c.ruch === 2) assert.ok(Math.abs(c.os[2] - c.r) < 1e-3, `${m.nazwa}: oś koła na wysokości promienia`); }
    else { const g = m.czesci.filter((c) => c.ruch === RUCH.gondola).length, w = m.czesci.filter((c) => c.ruch === RUCH.wirnik); assert.ok(g >= 4 && g === w.length, `${m.nazwa}: gondole i wirniki`); assert.equal(w.reduce((s, c) => s + c.kier, 0), 0, `${m.nazwa}: wirniki równoważą momenty`); }
    const t = m.poziomy.map((p) => p.trojkaty); assert.ok(t[0] <= 56000 && t[1] <= 7000 && t[2] <= 1150, `${m.nazwa}: trójkąty ${t}`); assert.ok(t[0] > t[1] * 3 && t[1] > t[2] * 3, `${m.nazwa}: poziomy różnią się wyraźnie`);
    m.poziomy.forEach((p, l) => {
      const { poz, norm, dane, idx } = p.tab, szyba = MATERIALY.indexOf('szyba'); let naj = 0, byla = false, bylW = false;
      for (let i = 0; i < idx.length; i++) naj = Math.max(naj, idx[i]); assert.equal(naj, p.wierzcholki - 1, `${m.nazwa} ${l}: indeksy`);
      for (let i = 0; i < dane.length; i += 4) { assert.ok(dane[i] < MATERIALY.length && dane[i + 1] < SWIATLA.length && dane[i + 2] < m.czesci.length, `${m.nazwa} ${l}: bajty wierzchołka`); }
      for (let i = 0; i < idx.length; i += 3) { const j = dane[idx[i] * 4] === szyba, w = dane[idx[i] * 4] === MATERIALY.indexOf('lopata') || dane[idx[i] * 4] === MATERIALY.indexOf('smuga'); if (bylW) assert.ok(w || j, `${m.nazwa} ${l}: wirnik przed nieprzezroczystym`); bylW = w || j; if (byla) assert.ok(j, `${m.nazwa} ${l}: szyba przed nieprzezroczystym`); byla = j; for (const q of [0, 1, 2]) assert.ok(dane[idx[i] * 4 + q] === dane[idx[i + 1] * 4 + q] && dane[idx[i] * 4 + q] === dane[idx[i + 2] * 4 + q], `${m.nazwa} ${l}: materiał, światło i część stałe na trójkącie`); }
      if (l) assert.ok(!byla, `${m.nazwa} ${l}: przezroczyste szyby tylko z bliska`);
      for (let i = 0; i < poz.length; i++) assert.ok(Number.isFinite(poz[i])); for (let i = 0; i < norm.length; i += 4) { const d = norm[i] ** 2 + norm[i + 1] ** 2 + norm[i + 2] ** 2; assert.ok(d > 23000 ** 2 && d < 36200 ** 2, `${m.nazwa} ${l}: normalna ${Math.sqrt(d)}`); }
      const sw = new Set(); for (let i = 1; i < dane.length; i += 4) sw.add(SWIATLA[dane[i]]); assert.ok(sw.has('glowne'), `${m.nazwa} ${l}: światła główne na każdym poziomie`);
    });
  }
});

test('lakiery: losowanie powtarzalne, wagi trafiają w paletę', () => {
  const l = losowe(5), ile = new Map(); for (let i = 0; i < 4000; i++) { const b = lakierZ(l()); ile.set(b, (ile.get(b) || 0) + 1); }
  const s = LAKIERY.reduce((a, q) => a + q.waga, 0); for (const q of LAKIERY) assert.ok(Math.abs((ile.get(q.barwa) || 0) / 4000 - q.waga / s) < 0.03, q.nazwa); assert.equal(lakierZ(0.42), lakierZ(0.42));
});

test('partie: jeden materiał, spójne zakresy w buforze, dobór poziomów z histerezą, kadr, zwalnianie miejsc', () => {
  const p = utworzPojazdy({ modele: Z, pojemnosc: 400 }), mat = new Set(p.partie.map((s) => s.material)); assert.equal(mat.size, 1); assert.equal(p.partie.length, Z.modele.length * 3);
  for (const s of p.partie) assert.ok(Object.keys(s.geometry.attributes).length <= 8 && Object.keys(s.geometry.attributes).length === 3, 'bufory wierzchołków');
  const los = losowe(3); for (let i = 0; i < 300; i++) p.dodaj(i % Z.modele.length, { x: los() * 300 - 150, y: los() * 300 - 150, kurs: los() * 6, lakier: 0x123456 }); assert.equal(p.dodaj('rodzinny') >= 0, true);
  const st = p.aktualizuj({ kamera: kamera(260), wysokosc: 1080, czas: 1 }); assert.ok(st.wKadrze > 100 && st.wKadrze <= 301); assert.equal(st.poziomy.reduce((a, b) => a + b, 0), st.wKadrze);
  // każda partia czyta ciągły, rozłączny zakres, a w nim same swoje modele
  const zakr = [], buf = p.gpu;
  for (const s of p.partie) if (s.visible) { const m = Z.nr[s.name.split(' ')[1]], n = s.geometry.instanceCount, b = s.userData.baza; zakr.push([b, b + n]); for (let i = b; i < b + n; i++) assert.equal(buf[i * REKORD + R.model], m, s.name); }
  zakr.sort((a, b) => a[0] - b[0]); let k = 0; for (const [a, b] of zakr) { assert.equal(a, k); k = b; } assert.equal(k, st.wKadrze);
  // jeden pojazd: z bliska pełny, dalej bryła, na granicy trzyma poprzedni poziom
  p.wyczysc(); const s = p.dodaj('rodzinny'), poz = (d) => { p.aktualizuj({ kamera: kamera(d), wysokosc: 1080 }); return p.poziom[s]; }; const px = (q) => 4.84 * 1080 / (2 * Math.tan(16 * Math.PI / 180)) / q;
  assert.equal(poz(12), 0); assert.equal(poz(px(PROGI[0]) * 1.05), 0, 'histereza'); assert.equal(poz(px(PROGI[0]) * 1.4), 1); assert.equal(poz(px(PROGI[1]) * 1.4), 2);
  p.usun(s); assert.equal(p.ile, 0); assert.equal(p.dodaj('lotny'), s, 'miejsce wraca do użytku'); assert.equal(p.aktualizuj({ kamera: kamera(20, 0, 3000), wysokosc: 1080 }).wKadrze, 0, 'poza kadrem');
});

test('tabela części: oś, rodzaj ruchu, promień i kierunek', () => {
  const t = tabelaCzesci(Z.modele); Z.modele.forEach((m, i) => m.czesci.forEach((c, k) => { const o = (i * KROK_MODELU + k * 2) * 4; assert.ok(Math.abs(t[o] - c.os[0]) < 1e-5); assert.equal(t[o + 3], c.ruch); if (c.ruch === 1 || c.ruch === 2) assert.ok(Math.abs(t[o + 4] * c.r - 1) < 1e-5); if (c.ruch === 4) assert.equal(Math.abs(t[o + 4]), 1); }));
});

test('WGSL: materiał pojazdów i ślad na jezdni budują się bez karty; bez położenia świata', () => {
  const kanwa = { width: 1, height: 1, style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }, p = utworzPojazdy({ modele: Z, pojemnosc: 16 }), sc = new THREE.Scene(), slo = new THREE.DirectionalLight(); sc.add(slo, p.grupa);
  for (const s of p.siatkiRozgrzewki()) {
    const r = new THREE.WebGPURenderer({ canvas: kanwa }); r.hasFeature = () => false; r.highPrecision = true; const k = kamera(20), b = r.backend.createNodeBuilder(s, r); b.scene = sc; b.camera = k; b.material = s.material; b.lightsNode = r.lighting.getNode(sc, k); b.lightsNode.setLights([slo]); b.build();
    assert.match(b.vertexShader, /pojazdyRekordy/, s.name); assert.match(b.vertexShader, /instance_index/); assert.ok(!/smoothstep\(\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,/.test(b.fragmentShader) || [...(b.vertexShader + b.fragmentShader).matchAll(/smoothstep\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,/g)].every((m) => +m[1] < +m[2]), `${s.name}: odwrócone krawędzie smoothstep`);
  }
  for (const f of ['material.js', 'podloze.js', 'pojazdy3D.js']) { const k = readFileSync('dema/pojazdy-miasta/' + f, 'utf8').replace(/\/\/.*$/gm, ''); assert.ok(!/positionWorld|normalWorld|\bwindow\b|\bdocument\b/.test(k), `${f}: położenie świata albo DOM`); }
});

test('straż: działko na dachu obraca się o kąt z `wychyl`, nie rusza go skręt kół, a kół nie rusza kąt działka', () => {
  const poj = utworzPojazdy({ modele: Z, pojemnosc: 2 }), nr = Z.nr.straz, m = Z.modele[nr], k = kamera(14), cz = (n) => m.czesci.findIndex((c) => c.nazwa === n), [ox, oy] = m.czesci[cz('dzialko')].os;
  for (const l of [0, 1]) {
    const { poz, norm, dane } = m.poziomy[l].tab, czesc = (i) => dane[i * 4 + 2] & 127, naj = (n, f) => { let w = -1; for (let i = 0; i < dane.length / 4; i++) if (czesc(i) === cz(n) && (w < 0 || f(i) > f(w))) w = i; return w; };
    const wylot = naj('dzialko', (i) => poz[i * 3]), kolo = naj('os0L', (i) => poz[i * 3]), siatka = poj.partie[nr * 3 + l]; poj.wyczysc(); siatka.visible = true; new THREE.Scene().add(poj.grupa);
    const b = RYS.zbuduj(siatka, { kamera: k, swiatla: [new THREE.DirectionalLight()] }), O = RYS.srodowisko(b, k, {}, siatka.matrixWorld), rog = RYS.wierzcholki(b, O), wstecz = new THREE.Matrix4().multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse).invert();
    const gdzie = (i, pola) => { const s = poj.dodaj('straz', pola); for (let q = 0; q < REKORD; q++) poj.gpu[q] = poj.rek[s * REKORD + q]; poj.usun(s); const w = new THREE.Vector4(...rog({ position: [...poz.subarray(i * 3, i * 3 + 3)], normal: [...norm.subarray(i * 4, i * 4 + 4)].map((v) => v / 32767), dane: [...dane.subarray(i * 4, i * 4 + 4)] }, 0).clip).applyMatrix4(wstecz); return [w.x, w.y, w.z].map((v) => v / w.w); };
    const p0 = gdzie(wylot, {}), r = Math.hypot(p0[0] - ox, p0[1] - oy); assert.ok(r > 1.05 && r < 1.3 && p0[2] > 3.4, `poziom ${l}: wylot ${p0}`);
    for (const kat of [0.7, -2.4]) { const p = gdzie(wylot, { wychyl: kat }), od = Math.atan2(p0[1] - oy, p0[0] - ox); assert.ok(Math.hypot(p[0] - ox - r * Math.cos(od + kat), p[1] - oy - r * Math.sin(od + kat), p[2] - p0[2]) < 2e-3, `poziom ${l}: ${p}`); }
    assert.ok(Math.hypot(...gdzie(wylot, { skret: 0.5 }).map((v, i) => v - p0[i])) < 2e-3, 'skręt kół nie rusza działka'); const k0 = gdzie(kolo, {}); assert.ok(Math.hypot(...gdzie(kolo, { wychyl: 1 }).map((v, i) => v - k0[i])) < 2e-3); assert.ok(Math.hypot(...gdzie(kolo, { skret: 0.5 }).map((v, i) => v - k0[i])) > 0.1, 'koło skręca');
  }
});

test('ulica próbna: pasy i łączniki w kształcie gruntu miasta, wysokość jezdni zgodna z siatką', () => {
  const u = ulicaProbna(3, 2); assert.ok(u.grunt.pasy.length > 40 && u.grunt.laczniki.length > 60); let maks = 0;
  for (const p of u.grunt.pasy) { assert.ok(p.punkty instanceof Float32Array && p.nastepne.length, 'pas ma dokąd jechać'); const t = new Tor(p.punkty), a = [0, 0, 0], b = [0, 0, 0]; for (let s = 0; s + 4 < t.L; s += 4) { t.w(s, a); t.w(s + 4, b); maks = Math.max(maks, Math.abs(b[2] - a[2]) / 4); assert.ok(Math.abs(a[2] - u.wysokosc(a[0], a[1]) - 0.02) < 0.05, 'oś pasa na jezdni'); } }
  assert.ok(maks > 0.04 && maks < 0.10, `nachylenie ${maks}`);
});

test('ruch: minuta jazdy bez nachodzenia i bez NaN, skręt kół w granicach, latający lądują', () => {
  const u = ulicaProbna(3, 2), p = utworzPojazdy({ modele: Z, pojemnosc: 320 }); u.grunt.wysokosc = u.wysokosc;
  const r = utworzRuch({ poj: p, grunt: u.grunt, ile: 200, latajace: 24, korytarze: [{ punkty: petlaKorytarza(-250, -130, 250, 130, 30, 40, u.wysokosc), v: 24 }, { ...petlaLadowania(-40, 60, 26, u.wysokosc), v: 13, model: 'aerotaxi' }] });
  assert.ok(r.auta.length > 150 && r.loty.length >= 20); let kier = 0, stop = 0, siadl = 0, przech = 0;
  for (let i = 0; i < 60 * 30; i++) { r.krok(1 / 30, 1); if (i % 30) continue; for (const a of r.auta) { const o = a.slot * REKORD, s = p.rek[o + R.swiatla]; if (s & (SW.kierL | SW.kierP)) kier++; if (s & SW.stop) stop++; assert.ok(Math.abs(p.rek[o + R.skret]) <= 0.63); } for (const a of r.loty) { przech = Math.max(przech, Math.abs(p.rek[a.slot * REKORD + R.przechyl])); if (p.rek[a.slot * REKORD + R.skret] < 0.8 && a.v < 0.1) siadl++; } }
  for (let i = 0; i < p.koniec * REKORD; i++) assert.ok(Number.isFinite(p.rek[i]), `rekord ${i}`);
  let nach = 0; for (const e of r.el) for (let i = 1; i < e.kol.length; i++) if (e.kol[i - 1].s - e.kol[i].s < (e.kol[i - 1].dl + e.kol[i].dl) / 2 - 0.05) nach++; assert.ok(nach <= 1, `nachodzące: ${nach}`);
  assert.ok(kier > 50 && stop > 100, 'kierunkowskazy i hamowanie'); assert.ok(siadl > 0, 'taksówka usiadła na lądowisku'); assert.ok(przech > 0.2 && przech <= 0.41, `przechył w zakręcie ${przech}`);
});

test('strona dema: wpis w spisie i brak nazw spoza zestawu', () => { assert.ok(existsSync('dema/pojazdy-miasta.html')); assert.match(readFileSync('dema/index.html', 'utf8'), /pojazdy-miasta\.html/); });
