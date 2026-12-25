// Pokład lewej strony ringu: `scripts/blender/lewa21/` + `scripts/lewa21-gry.mjs` → wpisy `moduly` w `assets/terra-nova/lewa21/lewa21.json`.
// Sprawdza gotowe pliki gry, nie generatory: wymiary z układu, trójkąty, kody powierzchni, skrajnię kolejki, okręgi łóż i zwrot ścian.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { MODULY_LEWA, SZEREGI_DWORCA, SZEREGI_LOZ } from '../src/game/ringStocznia/lewa21.js';
import { drzewo } from '../scripts/tor21-gry.mjs';

const KAT = new URL('../assets/terra-nova/lewa21/', import.meta.url), OPIS = JSON.parse(readFileSync(new URL('lewa21.json', KAT), 'utf8')), POKLAD = -842;
/** Najwięcej trójkątów brył razem z liniami i okręgami, poziomy 0…2 (umowa, punkt 12.2). */
const BUDZET = {
  'keja-gladka': [3000, 500, 60], 'keja-rozdzielnia': [4000, 1100, 60], 'keja-wezwanie': [3000, 500, 60], maszt: [1200, 250, 40], hala: [24000, 5700, 260], 'hala-czolo': [14000, 3000, 260],
  'znak-stacji': [12000, 2500, 310], 'pawilon-a': [16000, 3000, 180], 'pawilon-b': [16000, 3000, 180], 'parking-l': [9000, 1500, 120], 'parking-m': [14000, 2200, 150], 'parking-s': [16000, 2400, 210],
  'parking-koniec': [6000, 1500, 150], 'parking-dworzec': [16000, 2200, 150], 'wieza-nadzoru': [9000, 1500, 140], skraj: [1500, 500, 60], 'Pochylnia-DAL': [0, 0, 260]
};
/** Wystawanie poza długość modułu: pierwsze żebro hali stoi na styku modułów, a łoża leżą skosem na fali. */
const NADMIAR = { maszt: 39, hala: 34, 'hala-czolo': 1, 'parking-l': 4, 'parking-m': 8, 'parking-s': 13, 'parking-dworzec': 13, 'parking-koniec': 6 };
/** Maszt: trzon mieści się w obrysie 20 m, ale pierścień stanu ma 36 m, a krąg światła na pokładzie 97 m średnicy. Do osi szyny gracza zostaje 611 m (skrajnia 550). */
const SZERZEJ = { maszt: 39 };
/** Oszklony łącznik pawilonu dochodzi do ściany hali, więc wychodzi poza swój pas aż do jej gzymsu. */
const LACZNIK = { 'pawilon-a': 4212, 'pawilon-b': 4212 };
const WITRYNY = new Set(['hala', 'hala-czolo', 'pawilon-a', 'pawilon-b']), wpisy = Object.entries(OPIS.moduly).flatMap(([id, w]) => [[id, w], ...Object.entries(w.odmiany ?? {}).map(([o, q]) => [`${id}~${o}`, q])]);

await MeshoptDecoder.ready;
/** Plik → { nazwa siatki: { n, p, nor, kol, uv } } w narożnikach trójkątów. */
const pliki = new Map();
for (const [, w] of wpisy) {
  const b = readFileSync(new URL(w.plik, KAT)), { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''), s = {};
  scene.traverse((m) => {
    if (!m.isMesh) return; const a = m.geometry.attributes, i = m.geometry.index, n = i.count, q = { n, p: new Float32Array(n * 3), nor: new Float32Array(n * 3), kol: new Float32Array(n * 4), uv: new Float32Array(n * 2) };
    for (let j = 0; j < n; j++) { const v = i.getX(j); for (let k = 0; k < 3; k++) { q.p[j * 3 + k] = a.position.getComponent(v, k); q.nor[j * 3 + k] = a.normal.getComponent(v, k); } for (let k = 0; k < 4; k++) q.kol[j * 4 + k] = a.color.getComponent(v, k); if (a.uv) { q.uv[j * 2] = a.uv.getX(v); q.uv[j * 2 + 1] = a.uv.getY(v); } }
    s[m.name] = q;
  });
  pliki.set(w.plik, s);
}
const siatki = (w) => pliki.get(w.plik), rodzaj = (id) => id.split('~')[0];

test('zestaw ma każdy model pokładu, na który czeka układ, i nic ponad to', () => {
  const chce = Object.entries(MODULY_LEWA).filter(([, m]) => m.zestaw === 'poklad').map(([id]) => id); assert.deepEqual(Object.keys(OPIS.moduly).sort(), [...chce, 'Pochylnia-DAL'].sort());
  for (const [id, w] of wpisy) {
    assert.equal(w.poziomy.length, id === 'Pochylnia-DAL' ? 1 : 3, id); for (const q of [...w.poziomy, ...(w.linie ?? []), ...(w.kregi ?? []), ...(w.lampa ?? []), w.szyby, w.ekrany].filter(Boolean)) assert.equal(siatki(w)[q.siatka].n / 3, q.trojkaty, `${id} ${q.siatka}`);
    if (w.cien) assert.ok(siatki(w)[w.cien], id);
  }
  const naDysku = readdirSync(KAT).filter((f) => f.endsWith('.glb') && !f.startsWith('statek-')).sort(); assert.deepEqual(naDysku, [...new Set(wpisy.map(([, w]) => w.plik))].sort(), 'w katalogu zostają same pliki z opisu');
});

test('wymiary z układu: moduł mieści się w swoim pasie, wysokości i długości na każdym poziomie', () => {
  for (const [id, w] of wpisy) {
    const m = MODULY_LEWA[rodzaj(id)] ?? { dl: 1868, bok: [1841, 8198], z: [-861, 799] }, x = m.dl / 2 + (NADMIAR[rodzaj(id)] ?? 1); assert.equal(w.dl, m.dl, id);
    for (const { prostokat: p, nr } of w.poziomy) {
      assert.ok(p[0] >= -x && p[3] <= x, `${id} poziom ${nr}: długość ${p[0]}…${p[3]}`); const sz = SZERZEJ[rodzaj(id)] ?? 1; assert.ok(p[1] >= m.bok[0] - sz && p[4] <= (LACZNIK[rodzaj(id)] ?? m.bok[1]) + sz, `${id} poziom ${nr}: bok ${p[1]}…${p[4]}`); assert.ok(p[2] >= m.z[0] - 1.5 && p[5] <= m.z[1] + 1, `${id} poziom ${nr}: wysokość ${p[2]}…${p[5]}`);
      const szczyt = (k, q) => Math.max(q[5], w.lampa?.find((l) => l.poziom === k)?.prostokat[5] ?? -Infinity), roznica = szczyt(0, w.poziomy[0].prostokat) - szczyt(nr, p); if (!id.startsWith('parking') && !id.startsWith('pawilon')) assert.ok(Math.abs(roznica) < 24, `${id} poziom ${nr}: sylwetka niższa o ${roznica} m`);
    }
  }
});

test('trójkąty w budżecie, cały pokład poniżej 3 MB', () => {
  for (const [id, w] of wpisy) for (const { nr, trojkaty } of w.poziomy) { const ile = trojkaty + ['linie', 'kregi', 'lampa'].reduce((s, k) => s + (w[k]?.find((q) => q.poziom === nr)?.trojkaty ?? 0), 0); assert.ok(ile <= BUDZET[rodzaj(id)][nr], `${id} poziom ${nr}: ${ile}`); }
  assert.ok(OPIS.moduly.hala.szyby.trojkaty <= 600); const B = wpisy.reduce((s, [, w]) => s + statSync(new URL(w.plik, KAT)).size, 0); assert.ok(B < 3 * 1048576, `${(B / 1048576).toFixed(2)} MB`);
});

test('kody powierzchni: żadnych okien mieszkań, witryny tylko w hali i pawilonach, sterownia do 3% ścian', () => {
  const znane = [0, .035, .06, .11, .17, .26, .41, .44, .47, .471, .474, .61, .68, .81, .85, .89, 1];
  for (const [id, w] of wpisy) for (const [nazwa, q] of Object.entries(siatki(w))) {
    if (nazwa === 'ekrany') continue; let sciany = 0, sterownia = 0;
    for (let t = 0; t < q.n / 3; t++) {
      const k = q.kol[t * 12 + 3], c = q.kol.subarray(t * 12, t * 12 + 3), P = q.p.subarray(t * 9, t * 9 + 9); assert.ok(Math.abs(k - .35) > .02, `${id} ${nazwa}: kod okien mieszkań`); assert.ok(znane.some((v) => Math.abs(v - k) < .003), `${id} ${nazwa}: nieznany kod ${k}`); assert.ok(c.every((v) => v >= 0 && v <= 1), `${id} ${nazwa}: barwa ${c}`);
      if (Math.abs(k - .44) < .003) assert.ok(WITRYNY.has(rodzaj(id)), `${id}: witryna`);
      const u = [3, 4, 5].map((i) => P[i] - P[i - 3]), v = [6, 7, 8].map((i) => P[i] - P[i - 6]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], pole = Math.hypot(...n) / 2; assert.ok(Number.isFinite(pole), id);
      if (Math.abs(n[2]) < pole * 1.2) { sciany += pole; if (Math.abs(k - .26) < .003) sterownia += pole; }
    }
    if (nazwa === 'poziom0') assert.ok(sterownia <= sciany * .03, `${id}: sterownia ${(100 * sterownia / sciany).toFixed(1)}%`);
  }
});

test('hala nie wchodzi w skrajnię kolejki: ±200 m od osi, od pokładu do −325', () => {
  for (const id of ['hala', 'hala-czolo']) for (const [nazwa, q] of Object.entries(siatki(OPIS.moduly[id]))) {
    if (id === 'hala-czolo' && nazwa === 'poziom2') continue;                  // z daleka wylot zasłania malowane światło hali
    for (let i = 0; i < q.n; i++) { const g = Math.abs(q.p[i * 3 + 1] - 4700), z = q.p[i * 3 + 2]; assert.ok(!(g < 200 && z > POKLAD + 1 && z < -325), `${id} ${nazwa}: bok ${4700 + g}, z ${z}`); }
  }
});

test('keja: nad wnękami kanału nie niżej niż −691, a na pasie ściany doku (bok od 1841) nic nie wystaje', () => {
  for (const [id, w] of wpisy) if (id.startsWith('keja')) for (const [nazwa, q] of Object.entries(siatki(w))) for (let i = 0; i < q.n; i++) {
    const g = q.p[i * 3 + 1], z = q.p[i * 3 + 2]; if (g <= 1660) assert.ok(z >= -691, `${id} ${nazwa}: bok ${g}, z ${z}`); if (g > 1841) assert.ok(z <= -700, `${id} ${nazwa}: bok ${g}, z ${z}`);
  }
});

test('okręgi łóż leżą tam, gdzie układ stawia statki, w tej samej kolejności na każdym poziomie', () => {
  const szeregi = (id) => (id === 'parking-dworzec' ? SZEREGI_DWORCA : SZEREGI_LOZ.filter((q) => q.rzad === { 'parking-l': 1, 'parking-m': 2, 'parking-s': 4 }[id]));
  for (const id of ['parking-l', 'parking-m', 'parking-s', 'parking-dworzec']) {
    const M = szeregi(id).flatMap((q) => Array.from({ length: q.n }, (_, j) => { const x = (q.x0 ?? 0) + (j - (q.n - 1) / 2) * q.co; return [x, q.bok + q.fala * Math.cos(2 * Math.PI / 946 * x), q.dl, q.szer]; })), w = OPIS.moduly[id];
    for (const { siatka, poziom } of w.kregi) {
      const q = siatki(w)[siatka], S = M.map(() => [Infinity, Infinity, -Infinity, -Infinity, 0]);
      for (let i = 0; i < q.n; i++) { const nr = q.uv[i * 2 + 1], s = S[nr]; assert.ok(s && Number.isInteger(nr), `${id}: numer łoża ${nr}`); const x = q.p[i * 3], y = q.p[i * 3 + 1], z = q.p[i * 3 + 2]; s[0] = Math.min(s[0], x); s[1] = Math.min(s[1], y); s[2] = Math.max(s[2], x); s[3] = Math.max(s[3], y); s[4]++; assert.ok(z > -842 && z < -836, `${id}: okrąg na z ${z}`); assert.ok(q.uv[i * 2] > 0, `${id}: linia bez szerokości`); }
      S.forEach((s, nr) => { const [x, y, dl] = M[nr]; assert.ok(s[4] > 0, `${id}: łoże ${nr} bez okręgu`); if (poziom < 2) { assert.ok(Math.hypot((s[0] + s[2]) / 2 - x, (s[1] + s[3]) / 2 - y) < 2, `${id}: łoże ${nr} obok miejsca z układu`); assert.ok(s[3] - s[1] < dl + 4 && s[2] - s[0] < dl, `${id}: łoże ${nr}`); } });
    }
  }
});

test('ekrany: znak stacji ma dwa po 420 × 140 m, zejścia i perony mają swoje, UV w metrach', () => {
  const lista = (id) => OPIS.moduly[id].ekrany.lista; assert.equal(lista('znak-stacji').length, 2); for (const e of lista('znak-stacji')) assert.ok(Math.abs(e.szer - 420) < .1 && Math.abs(e.wys - 140) < .1 && e.nazwa === 'odjazdy'); assert.equal(lista('znak-stacji')[0].ku[0] * lista('znak-stacji')[1].ku[0], -1);
  assert.equal(lista('hala').length, 8); for (const id of ['pawilon-a', 'pawilon-b']) assert.equal(lista(id).length, 1);
  for (const id of ['znak-stacji', 'hala', 'pawilon-a', 'pawilon-b']) { const q = siatki(OPIS.moduly[id]).ekrany; for (let i = 0; i < q.n; i++) { const e = lista(id)[Math.round(q.kol[i * 4 + 1] * 255)]; assert.ok(Math.abs(Math.abs(q.uv[i * 2]) - e.szer / 2) < .3 && q.uv[i * 2 + 1] > -.1 && q.uv[i * 2 + 1] < e.wys + .3, id); } }
});

test('stan masztu wezwania niesie osobna siatka na każdym poziomie: klinga na czubku, pierścień w dwóch trzecich wysokości i krąg na pokładzie', () => {
  const w = OPIS.moduly.maszt; assert.deepEqual(w.lampa.map((q) => q.poziom), [0, 1, 2]);
  for (const { siatka } of w.lampa) {
    const q = siatki(w)[siatka], gdzie = { czubek: 0, pierscien: 0, krag: 0 }; for (let i = 0; i < q.n; i++) { const r = Math.hypot(q.p[i * 3], q.p[i * 3 + 1] - 3560), z = q.p[i * 3 + 2]; if (z > -510 && r < 9) gdzie.czubek++; if (z > -600 && z < -540 && r > 17) gdzie.pierscien++; if (z < -840 && r > 40) gdzie.krag++; }
    assert.ok(gdzie.czubek >= 9 && gdzie.pierscien >= 12 && gdzie.krag >= 12, `${siatka}: ${JSON.stringify(gdzie)}`);
  }
});

test('drzewa: plik ma osiem liczb na drzewo, moduły dzielą go bez dziur', () => {
  const n = statSync(new URL('drzewa.bin', KAT)).size / 32, z = wpisy.filter(([, w]) => w.drzewa).map(([, w]) => w.drzewa).sort((a, b) => a[0] - b[0]); let od = 0; for (const [a, ile] of z) { assert.equal(a, od); od += ile; } assert.equal(od, n); assert.ok(OPIS.moduly['parking-m'].drzewa[1] >= 40 && OPIS.moduly.hala.drzewa[1] >= 40);
});

test('ściany patrzą na zewnątrz: promień z góry i z boku nie trafia najpierw w tył trójkąta', () => {
  for (const [id, w] of wpisy) for (const { siatka, nr, prostokat: p } of w.poziomy) {
    // wąskie pasy światła i lampa masztu są w osobnych siatkach, a domykają bryłę
    const b = siatki(w)[siatka], inne = ['linie', 'lampa'].map((k) => siatki(w)[k + nr]).filter(Boolean), q = { n: inne.reduce((s, l) => s + l.n, b.n), p: null }; q.p = new Float32Array(q.n * 3); [b, ...inne].reduce((od, l) => { q.p.set(l.p, od); return od + l.p.length; }, 0);
    const obie = drzewo(q, true), przod = drzewo(q), R = Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2]); let ile = 0, zle = 0;
    for (let i = 0; i < 4000; i++) {
      const dz = .03 + .95 * ((i * 0.7548776662) % 1), r = Math.sqrt(1 - dz * dz), a = i * 2.399963, k0 = id === 'hala' ? 0 : id === 'hala-czolo' ? Math.abs(r * Math.cos(a)) : r * Math.cos(a), dl = Math.hypot(k0, r * Math.sin(a), dz), d = [k0 / dl, r * Math.sin(a) / dl, dz / dl], c = [0, 1, 2].map((k) => p[k] + (p[k + 3] - p[k]) * ((i * [.5698402910, .3247179572, .8191725134][k]) % 1)), o = c.map((v, k) => v + d[k] * R);      // otwarty koniec hali zamyka `hala-czolo`, a jego plecy zasłania hala: tych dwóch kierunków w grze nie widać; pod keją od strony kanału jest ściana kadłuba
      const t = obie(...o, -d[0], -d[1], -d[2], R * 3); if (t < 0 || t >= b.n / 3 || (id.startsWith('keja') && o[1] < 1655 && o[2] + (1655 - o[1]) * d[2] / d[1] < -691) || o[2] - d[2] * obie.d < POKLAD + .5) continue; const blisko = obie.d; ile++; if (przod(...o, -d[0], -d[1], -d[2], R * 3) < 0 || przod.d > blisko + R * .002) zle++;
    }
    assert.ok(ile > 150, `${id} poziom ${nr}: trafień ${ile}`); assert.ok(zle <= Math.max(8, ile * .012), `${id} poziom ${nr}: tył ściany w ${zle} z ${ile}`);
  }
});

test('sąsiednie poziomy mają zbliżony ton: średnia barwa widziana z góry i z boku różni się najwyżej o jedną trzecią', () => {
  const ton = (q, p) => { const t = drzewo(q), s = [0, 0, 0]; let n = 0; for (let i = 0; i < 2500; i++) { const a = (i % 8) * Math.PI / 4 + .3, d = [Math.cos(a) * .6, Math.sin(a) * .6, .8], c = [0, 1, 2].map((k) => p[k] + (p[k + 3] - p[k]) * ((i * [.5698402910, .3247179572, .8191725134][k]) % 1)), R = 5000, k = t(...c.map((v, j) => v + d[j] * R), -d[0], -d[1], -d[2], R * 2); if (k < 0) continue; n++; for (let j = 0; j < 3; j++) s[j] += q.kol[k * 12 + j]; } return s.map((v) => v / Math.max(1, n)); };
  for (const [id, w] of wpisy) {
    if (id === 'Pochylnia-DAL') continue; const L = w.poziomy.map((q) => ton(siatki(w)[q.siatka], w.poziomy[0].prostokat)), jasnosc = (c) => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
    assert.ok(Math.abs(jasnosc(L[1]) / jasnosc(L[0]) - 1) < .34, `${id}: poziom 1 ${L[1].map((v) => v.toFixed(3))} wobec ${L[0].map((v) => v.toFixed(3))}`);
  }
});
