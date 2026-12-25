// Wieże i mur lewej strony ringu: `scripts/blender/wieze21/` + `scripts/wieze21-gry.mjs` → `assets/terra-nova/wieze21/`.
// Sprawdza gotowe pliki gry, nie generatory: wymiary i zarysy z układu, budżety, kody powierzchni, osie kul, linie światła i zwrot ścian.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { profilBrzegu21 } from '../src/game/ringStocznia/brzeg21.js';
import { RODZAJE_WIEZ } from '../src/game/ringStocznia/wieze21.js';
import { drzewo } from '../scripts/tor21-gry.mjs';

const KAT = new URL('../assets/terra-nova/wieze21/', import.meta.url), czytaj = (n) => JSON.parse(readFileSync(new URL(n, KAT), 'utf8')).moduly, WIEZE = czytaj('wieze21.json'), BURTA = czytaj('burta.json');
/** Najwięcej trójkątów brył razem z liniami, poziomy 0…2 (umowa kształtu lewej strony, punkty 5.1 i 5.2). */
const BUDZET = {
  'baszta-rog': [14000, 2600, 260], 'baszta-mur': [9000, 1700, 170], 'baszta-molo': [3000, 600, 80], 'konsola-mur': [900, 250, 40], 'konsola-port': [900, 250, 40], 'konsola-c03': [1500, 350, 50], 'jarzmo-wielkie': [2500, 450, 0], 'jarzmo-srednie': [1600, 300, 0],
  'kula-wielka': [8500, 1500, 220], 'kula-srednia': [5500, 1000, 140], 'kula-mala': [2200, 420, 60], dzialko: [900, 180, 24],
  gzyms: [900, 250, 20], 'pas-szeroki': [2500, 500, 60], 'pas-waski': [2500, 500, 60], rama: [1400, 350, 60], slup: [1200, 300, 30], 'spod-szeroki': [1500, 350, 30], 'spod-waski': [1500, 350, 30], 'spod-skos-a': [1500, 350, 40], 'spod-skos-b': [3000, 700, 80]
};
const RK = { 'kula-wielka': 450, 'kula-srednia': 250, 'kula-mala': 130, dzialko: 90 }, TYP = { 'baszta-rog': 'rog', 'baszta-mur': 'mur', 'baszta-molo': 'molo' };
const wpisy = [...Object.entries(WIEZE), ...Object.entries(BURTA)].flatMap(([id, w]) => [[id, w], ...Object.entries(w.odmiany ?? {}).map(([o, q]) => [`${id}~${o}`, q])]), rodzaj = (id) => id.split('~')[0];

await MeshoptDecoder.ready;
const pliki = new Map();
for (const [, w] of wpisy) {
  const b = readFileSync(new URL(w.plik, KAT)), { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''), s = {};
  scene.traverse((m) => {
    if (!m.isMesh) return; const a = m.geometry.attributes, i = m.geometry.index, n = i.count, q = { n, wierzcholkow: a.position.count, p: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4), uv: new Float32Array(n * 2) };
    for (let j = 0; j < n; j++) { const v = i.getX(j); for (let k = 0; k < 3; k++) { q.p[j * 3 + k] = a.position.getComponent(v, k); q.nor[j * 3 + k] = a.normal.getComponent(v, k); } for (let k = 0; k < 4; k++) q.kol[j * 4 + k] = a.color.getComponent(v, k); q.uv[j * 2] = a.uv.getX(v); }
    s[m.name] = q;
  });
  pliki.set(w.plik, s);
}
const siatki = (w) => pliki.get(w.plik), wPoziomie = (w, nr) => [siatki(w)['poziom' + nr], siatki(w)['linie' + nr]].filter(Boolean);
/** Promień zarysu baszty na wysokości z (dolna połowa to odbicie). */
function zarys(T, z) { const g = z < T.zs ? 2 * T.zs - z : z, L = T.zarys; for (let i = 1; i < L.length; i++) { const [r0, z0] = L[i - 1], [r1, z1] = L[i]; if (g <= z0 && g >= z1) return z0 === z1 ? Math.max(r0, r1) : r1 + (r0 - r1) * (g - z1) / (z0 - z1); } return g > L[0][1] ? L[0][0] : L[L.length - 1][0]; }
/** Boki profilu kadłuba na wysokości z dla szerokości W: najdalszy punkt od osi. */
function profil(W) { const wy = new Float64Array(20); profilBrzegu21(W, wy); return Array.from({ length: 10 }, (_, i) => [wy[2 * i], wy[2 * i + 1]]); }

test('zestaw ma wszystkie modele z umowy, trzy poziomy i nic ponad to', () => {
  assert.deepEqual(wpisy.filter(([id]) => !id.includes('~')).map(([id]) => id).sort(), Object.keys(BUDZET).sort()); assert.ok(BURTA['pas-szeroki'].odmiany[1] && BURTA['pas-waski'].odmiany[1]);
  for (const [id, w] of wpisy) { assert.equal(w.poziomy.length, id.startsWith('jarzmo') ? 2 : 3, id); for (const q of [...w.poziomy, ...(w.linie ?? [])]) assert.equal(siatki(w)[q.siatka].n / 3, q.trojkaty, `${id} ${q.siatka}`); }
  assert.deepEqual(readdirSync(KAT).filter((f) => f.endsWith('.glb')).sort(), wpisy.map(([, w]) => w.plik).sort(), 'w katalogu zostają same pliki z opisu');
});

test('trójkąty w budżecie, pliki do 2,5 MB, wieże na karcie do 4 MB, mur do 1,5 MB', () => {
  const zle = []; for (const [id, w] of wpisy) for (let nr = 0; nr < 3; nr++) { const ile = wPoziomie(w, nr).reduce((s, q) => s + q.n / 3, 0); if (ile > BUDZET[rodzaj(id)][nr]) zle.push(`${id} poziom ${nr}: ${ile}`); } assert.deepEqual(zle, []);
  const naKarcie = (O) => wpisy.filter(([id]) => O[rodzaj(id)]).reduce((s, [, w]) => s + Object.values(siatki(w)).reduce((t, q) => t + q.wierzcholkow * 24 + q.n * 4, 0), 0) / 1048576, B = wpisy.reduce((s, [, w]) => s + statSync(new URL(w.plik, KAT)).size, 0) / 1048576;
  assert.ok(B < 2.5, `pliki ${B.toFixed(2)} MB`); assert.ok(naKarcie(WIEZE) < 4, `wieże ${naKarcie(WIEZE).toFixed(2)} MB`); assert.ok(naKarcie(BURTA) < 1.5, `mur ${naKarcie(BURTA).toFixed(2)} MB`);
});

test('baszta trzyma się zarysu kolizji do 5 m, a góra i dół są swoim odbiciem', () => {
  for (const [id, typ] of Object.entries(TYP)) {      // najdalszy poziom to wielokąt o polu koła: jego rogi wystają o ułamek promienia
    const T = RODZAJE_WIEZ[typ], w = WIEZE[id];
    for (const nr of [0, 1, 2]) for (const q of wPoziomie(w, nr)) {
      let odst = 0, gdzie = ''; for (let i = 0; i < q.n; i++) {
        const x = q.p[i * 3], y = q.p[i * 3 + 1], z = q.p[i * 3 + 2], r = Math.hypot(x, y); let d = r - zarys(T, z) * (nr === 2 ? 1.1 : 1); const pod = Math.max(z - T.podloga, 2 * T.zs - T.podloga - z); if (pod > 0) d = Math.max(d, pod - 25);      // kołnierz studni i osprzęt na podłodze: do 25 m
        if (T.sciana && Math.hypot(x, y - T.sciana.od, z - T.zs) < 1.56 * T.sciana.R) continue;      // oprawa kuli w ścianie stoi w jej bryle kolizji
        if (y < -T.r * .4 && (typ === 'molo' ? Math.abs(z + 900) < 230 : z < -3200)) continue;      // stopa ku kadłubowi, siodło mola
        if (typ === 'molo' && Math.abs(z + 900) < 70 && r < 340) continue; if (d > odst) { odst = d; gdzie = `${x.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)}`; }
      }
      assert.ok(odst <= 5, `${id} poziom ${nr}: ${odst.toFixed(1)} m poza zarysem przy ${gdzie}`);
    }
    // najdalszy promień w pasach wysokości: ten sam nad i pod płaszczyzną odbicia
    const q = siatki(w).poziom0, pas = (zn) => { const o = new Float32Array(20); for (let i = 0; i < q.n; i++) { const y = q.p[i * 3 + 1], h = zn * (q.p[i * 3 + 2] - T.zs); if (h < 0 || y < Math.hypot(q.p[i * 3], y) * .6) continue; const k = Math.min(19, Math.floor(h / (T.podloga - T.zs) * 18)); o[k] = Math.max(o[k], Math.hypot(q.p[i * 3], y)); } return o; }, a = pas(1), b = pas(-1); a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) < .2, `${id}: pas ${k}, góra ${v}, dół ${b[k]}`));
  }
});

test('kula: zero w środku, lufa ku +Y, czoło klina na 1,25 R, żebra do 1,10 R, szczelina pośrodku czoła', () => {
  for (const [id, R] of Object.entries(RK)) for (const nr of [0, 1, 2]) {
    const S = wPoziomie(WIEZE[id], nr); let przod = 0, tyl = 0, reszta = 0, zebra = 0, sw = [Infinity, Infinity, -Infinity, -Infinity], sy = 0;
    for (const q of S) for (let i = 0; i < q.n; i++) {
      const x = q.p[i * 3] / R, y = q.p[i * 3 + 1] / R, z = q.p[i * 3 + 2] / R, r = Math.hypot(x, y, z), swieci = q.kol[i * 4 + 3] > .95 && q.kol[i * 4] < q.kol[i * 4 + 2]; przod = Math.max(przod, y); tyl = Math.min(tyl, y); if (y < -.45) zebra = Math.max(zebra, r); else if (!(y > .7 && Math.abs(x) < .28 && Math.abs(z) < .4)) reszta = Math.max(reszta, r);
      if (swieci) { sw = [Math.min(sw[0], x), Math.min(sw[1], z), Math.max(sw[2], x), Math.max(sw[3], z)]; sy = y; }
    }
    const dz = id === 'dzialko' && nr === 2; if (!dz) assert.ok(przod > 1.245 && przod < 1.265, `${id} poziom ${nr}: czoło ${przod.toFixed(3)} R`); assert.ok(zebra <= 1.105 && tyl > -1.105, `${id} poziom ${nr}: żebra ${zebra.toFixed(3)} R`); assert.ok(reszta < 1.045, `${id} poziom ${nr}: pancerz ${reszta.toFixed(3)} R`);
    assert.ok(Math.abs(sw[0] + sw[2]) < .01 && Math.abs(sw[1] + sw[3]) < .01 && sy > (dz ? 1 : 1.2), `${id} poziom ${nr}: szczelina ${sw.map((v) => v.toFixed(2))} na ${sy.toFixed(2)} R`); assert.ok(sw[3] - sw[1] > 4 * (sw[2] - sw[0]), `${id} poziom ${nr}: szczelina jest pionowa i wąska`);
  }
});

test('jarzmo nie zahacza o kulę w ruchu: klin i żebra przechodzą przez nie przy każdym podniesieniu', () => {
  for (const [j, k, h] of [['jarzmo-wielkie', 'kula-wielka', 280 / 450], ['jarzmo-srednie', 'kula-srednia', 155 / 250]]) {
    const R = RK[k], J = siatki(WIEZE[j]).poziom0, K = siatki(WIEZE[k]).poziom0;
    // obrót kuli wokół X: punkt klina albo żebra zakreśla okrąg o stałym x; jarzmo nie może mieć na nim nic między −12° a 85°
    const P = []; for (let i = 0; i < K.n; i++) { const x = K.p[i * 3] / R, y = K.p[i * 3 + 1] / R, z = K.p[i * 3 + 2] / R, r = Math.hypot(y, z); if (Math.hypot(x, r) > 1.035) P.push([Math.abs(x), r, Math.atan2(z, y)]); }
    for (let i = 0; i < J.n; i++) { const x = Math.abs(J.p[i * 3]) / R, y = J.p[i * 3 + 1] / R, z = J.p[i * 3 + 2] / R; if (z < -h + .03) continue; const r = Math.hypot(y, z), a = Math.atan2(z, y); for (let m = 0; m < P.length; m += 7) { const [px, pr, pa] = P[m]; if (px < x - .03 || r > pr) continue; let d = a - pa; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI)); assert.ok(!(d > -.21 && d < 1.49) || px < x - .03, `${j}: ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)} na drodze klina albo żeber`); } }
  }
});

test('kody powierzchni: żadnych okien mieszkań ani witryn, sterownia do 3% ścian, kula bez spoin ringu', () => {
  const znane = [0, .035, .06, .11, .17, .26, .41, .61, .81, .85, 1];
  for (const [id, w] of wpisy) for (const [nazwa, q] of Object.entries(siatki(w))) {
    let sciany = 0, sterownia = 0; for (let t = 0; t < q.n / 3; t++) {
      const k = q.kol[t * 12 + 3], c = q.kol.subarray(t * 12, t * 12 + 3), P = q.p.subarray(t * 9, t * 9 + 9); assert.ok(znane.some((v) => Math.abs(v - k) < .003), `${id} ${nazwa}: kod ${k}`); assert.ok(c.every((v) => v >= 0 && v <= 1)); if (rodzaj(id) in RK || id.startsWith('jarzmo')) assert.ok(k > .1, `${id} ${nazwa}: kod ${k} na części obrotowej`);
      const u = [3, 4, 5].map((i) => P[i] - P[i - 3]), v = [6, 7, 8].map((i) => P[i] - P[i - 6]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], pole = Math.hypot(...n) / 2; if (Math.abs(n[2]) < pole * 1.2) { sciany += pole; if (Math.abs(k - .26) < .003) sterownia += pole; }
    }
    assert.ok(sterownia <= sciany * .03, `${id} ${nazwa}: sterownia ${(100 * sterownia / sciany).toFixed(1)}%`);
  }
});

test('elementy muru: długość modułu, zakresy z umowy, spody leżą na profilu kadłuba', () => {
  const ZAKRES = { gzyms: [-57.5, 22, -873, -780], 'pas-szeroki': [-900, 260, -2481, -999], 'pas-waski': [-393, 260, -2481, -830], rama: [-60, 422, -2791, -1099], slup: [-101, 322, -2791, -1000], 'spod-szeroki': [-500, 1330, -4110, -2490], 'spod-waski': [-10, 530, -4460, -2490] };
  for (const [id, w] of wpisy) { const g = ZAKRES[rodzaj(id)]; if (g) for (const nr of [0, 1, 2]) for (const q of wPoziomie(w, nr)) { const p = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < q.n * 3; i++) { p[i % 3] = Math.min(p[i % 3], q.p[i]); p[i % 3 + 3] = Math.max(p[i % 3 + 3], q.p[i]); } assert.ok(p[0] >= -w.dl / 2 - .1 && p[3] <= w.dl / 2 + .1, `${id} poziom ${nr}: długość ${p[0]}…${p[3]}`); assert.ok(p[1] >= g[0] - .1 && p[4] <= g[1] + .1 && p[2] >= g[2] - .1 && p[5] <= g[3] + .1, `${id} poziom ${nr}: ${p.map((v) => v.toFixed(0))}`); } }
  // skosy mają bok bezwzględny: żaden punkt nie wchodzi w kadłub głębiej niż 60 m i nie odstaje o więcej niż 130 m
  for (const [id, Wa, Wb] of [['spod-skos-a', 10600, 8900], ['spod-skos-b', 8900, 5500]]) for (const nr of [0, 1, 2]) { const w = BURTA[id], q = siatki(w)['poziom' + nr]; for (let i = 0; i < q.n; i++) { const f = q.p[i * 3] / w.dl + .5, P = profil(Wa + (Wb - Wa) * f).slice(5), y = q.p[i * 3 + 1], z = q.p[i * 3 + 2]; let d = Infinity; for (let k = 1; k < P.length; k++) { const [ay, az] = P[k - 1], [by, bz] = P[k], ty = by - ay, tz = bz - az, l = Math.hypot(ty, tz), t = Math.min(1, Math.max(0, ((y - ay) * ty + (z - az) * tz) / (l * l))), ey = y - ay - ty * t, ez = z - az - tz * t, o = Math.hypot(ey, ez) * Math.sign(-ey * tz + ez * ty || 1); if (Math.abs(o) < Math.abs(d)) d = o; } assert.ok(d > -60 && d < 130, `${id} poziom ${nr}: ${d.toFixed(0)} m od kadłuba przy ${f.toFixed(2)}, ${y.toFixed(0)}, ${z.toFixed(0)}`); } }
});

test('moduły muru stykają się bez schodka: rury i krawędzie mają na obu końcach ten sam przekrój', () => {
  for (const id of ['gzyms', 'pas-szeroki', 'pas-waski', 'spod-szeroki', 'spod-waski']) for (const [n, w] of wpisy.filter(([k]) => rodzaj(k) === id)) { const q = siatki(w).poziom0, K = [new Set(), new Set()]; for (let i = 0; i < q.n; i++) { const x = q.p[i * 3]; if (Math.abs(Math.abs(x) - 473) < .05) K[x > 0 ? 1 : 0].add(`${q.p[i * 3 + 1].toFixed(1)},${q.p[i * 3 + 2].toFixed(1)}`); } assert.ok(K[0].size > 8, n); const roznych = [...K[0]].filter((k) => !K[1].has(k)).length; assert.ok(roznych <= K[0].size * .02, `${n}: ${roznych} z ${K[0].size}`); }
});

test('ściany patrzą na zewnątrz: promień z boku, z góry i od spodu nie trafia najpierw w tył trójkąta', () => {
  const bledy = [];
  for (const [id, w] of wpisy) for (const { siatka, nr, prostokat: p } of w.poziomy) {
    const S = wPoziomie(w, nr), q = { n: S.reduce((s, l) => s + l.n, 0), p: null }; q.p = new Float32Array(q.n * 3); S.reduce((od, l) => { q.p.set(l.p, od); return od + l.p.length; }, 0); const obie = drzewo(q, true), przod = drzewo(q), R = Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]), wieza = rodzaj(id) in WIEZE; let ile = 0, zle = 0, gdzie = '';
    for (let i = 0; i < 4000; i++) {
      const h = -.95 + 1.9 * ((i * 0.7548776662) % 1), r = Math.sqrt(1 - h * h), a = i * 2.399963; let d = [r * Math.cos(a), r * Math.sin(a), h]; if (id.startsWith('baszta') && nr === 2) d[1] = Math.abs(d[1]);      // z daleka trzon nie ma tyłu, bo stoi w kadłubie
      if (!wieza || id.startsWith('jarzmo')) { d[1] = Math.abs(d[1]) + .25; if (id.startsWith('jarzmo')) d[2] = Math.abs(d[2]) + .35; else if (id === 'gzyms') d[2] = Math.abs(d[2]); else { d[0] = id.startsWith('spod-skos') ? Math.abs(d[0]) + .2 : d[0] * .8; if (id.startsWith('spod')) d[2] = -Math.abs(d[2]); } const l = Math.hypot(...d); d = d.map((v) => v / l); }      // plecy muru stoją w kadłubie, spód jarzma w studni
      const c = [0, 1, 2].map((k) => p[k] + (p[k + 3] - p[k]) * ((i * [.5698402910, .3247179572, .8191725134][k]) % 1)), o = c.map((v, k) => v + d[k] * R), t = obie(...o, -d[0], -d[1], -d[2], R * 3); if (t < 0) continue; const blisko = obie.d; const x = o[0] - d[0] * blisko, y = o[1] - d[1] * blisko; if (id.startsWith('pas') && d[2] < 0 && y < 0) continue; if (id.startsWith('jarzmo') && x * d[0] + y * d[1] < 0) continue; ile++;      // pod okapem jest kadłub, w środku jarzma kula if (przod(...o, -d[0], -d[1], -d[2], R * 3) < 0 || przod.d > blisko + R * .002) { zle++; gdzie = o.map((v, k) => (v - d[k] * blisko).toFixed(0)).join(', '); }
    }
    if (ile <= 150 || zle > Math.max(8, ile * .02)) bledy.push(`${id} ${siatka}: tył ściany w ${zle} z ${ile}, np. ${gdzie}`);
  }
  assert.deepEqual(bledy, []);
});

test('sąsiednie poziomy mają zbliżony ton: średnia jasność z boku różni się najwyżej o jedną trzecią', () => {
  const ton = (q, p, wieza) => { const t = drzewo(q); let s = 0, n = 0; for (let i = 0; i < 2500; i++) { const a = wieza ? (i % 8) * Math.PI / 4 + .3 : .5 + (i % 8) * .3, d = [Math.cos(a) * .9, Math.sin(a) * .9, (i % 3 - 1) * .43], c = [0, 1, 2].map((k) => p[k] + (p[k + 3] - p[k]) * ((i * [.5698402910, .3247179572, .8191725134][k]) % 1)), k = t(...c.map((v, j) => v + d[j] * 9000), -d[0], -d[1], -d[2], 18000); if (k < 0) continue; n++; s += q.kol[k * 12] * .2126 + q.kol[k * 12 + 1] * .7152 + q.kol[k * 12 + 2] * .0722; } return s / Math.max(1, n); };
  const zle = []; for (const [id, w] of wpisy) { const L = w.poziomy.map((q) => ton(siatki(w)[q.siatka], w.poziomy[0].prostokat, rodzaj(id) in WIEZE)); for (let i = 1; i < L.length; i++) if (Math.abs(L[i] / L[0] - 1) >= .34) zle.push(`${id}: poziom ${i} ${L[i].toFixed(3)} wobec ${L[0].toFixed(3)}`); } assert.deepEqual(zle, []);
});
