// SIATKI RINGU DLA WYPIEKU PÓL KOLIZJI (`scripts/ring21-bryly.mjs`): te same modele, których używa gra, w metrach i osiach gry
// (x — wzdłuż lotu, y — w kosmos, z — w górę), jako płaskie listy trójkątów. Portal, port i hala leżą na stycznej do ringu, więc
// `rozwin` układa je po łuku: pole jest wtedy w metrach (luk, bok, z) i pasuje do obu planet (różnica strzałek najwyżej 0,8 m).
import { readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const pamiec = new Map();

async function wczytaj(plik) {
  if (!pamiec.has(plik)) pamiec.set(plik, (async () => {
    const b = readFileSync(join(REPO, 'assets', plik));
    await MeshoptDecoder.ready;
    const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '');
    return scene;
  })());
  return pamiec.get(plik);
}
const MONTAZ = {};
const montaz = (plik) => (MONTAZ[plik] ??= JSON.parse(readFileSync(join(REPO, 'assets', plik), 'utf8')));

/** Trójkąty geometrii three → { t: Float32Array × 9, czesc: Uint16Array (numer części), nazwy }. `skala` — jednostki modelu na metry. */
export function zGeometrii(geo, skala = 1, czesci = null) {
  const p = geo.attributes.position, ix = geo.index, n = ix ? ix.count : p.count, t = new Float32Array(n * 3), czesc = new Uint16Array(n / 3), nazwy = czesci ? Object.keys(czesci) : [''];
  for (let i = 0; i < n; i++) { const v = ix ? ix.getX(i) : i; t[3 * i] = p.getX(v) * skala; t[3 * i + 1] = p.getY(v) * skala; t[3 * i + 2] = p.getZ(v) * skala; }
  if (czesci) nazwy.forEach((k, nr) => { const c = czesci[k]; czesc.fill(nr, c.start / 3, (c.start + c.ile) / 3); });
  return { t, czesc, nazwy };
}

/** Model z `orbita-21.glb` albo `porty-c.glb` (w plikach kilometry). */
export async function modelRingu(nazwa) {
  const port = /^(R01|H02|M03|P04)/.test(nazwa), scena = await wczytaj(port ? 'porty-c.glb' : 'terra-nova/orbita-21.glb'), m = scena.getObjectByName(nazwa);
  if (!m?.isMesh) throw new Error('Brak modelu ' + nazwa);
  return zGeometrii(m.geometry, 1000, montaz(port ? 'terra-nova/porty-c.montaz.json' : 'terra-nova/orbita-21.montaz.json')[nazwa]);
}
/** Pełna postać modułu dworca (`poziom0`) i jego szyby. */
export async function modelDworca(nazwa, szyby = true) {
  const scena = await wczytaj(`terra-nova/dworzec21/${nazwa}.glb`), w = [];
  scena.updateMatrixWorld(true);
  scena.traverse((m) => { if (m.isMesh && (m.name === 'poziom0' || (szyby && m.name === 'szklo0'))) { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); w.push(zGeometrii(g)); } });
  if (!w.length) throw new Error('Brak dworca ' + nazwa);
  return polacz(...w);
}

export function polacz(...lista) {
  const n = lista.reduce((s, q) => s + q.t.length, 0), t = new Float32Array(n), czesc = new Uint16Array(n / 9), nazwy = [];
  let o = 0;
  for (const q of lista) { t.set(q.t, o); const b = nazwy.length; for (let i = 0; i < q.czesc.length; i++) czesc[o / 9 + i] = q.czesc[i] + b; nazwy.push(...q.nazwy); o += q.t.length; }
  return { t, czesc, nazwy };
}
/** Kopia przesunięta (i obrócona o 180° wokół pionu). */
export function przesun(q, dx = 0, dy = 0, dz = 0, obrot = false) {
  const t = new Float32Array(q.t.length), s = obrot ? -1 : 1;
  for (let i = 0; i < t.length; i += 3) { t[i] = s * q.t[i] + dx; t[i + 1] = s * q.t[i + 1] + dy; t[i + 2] = q.t[i + 2] + dz; }
  return { ...q, t };
}
/** Tylko trójkąty spełniające warunek (numer części, środek x, y, z, nazwa części). */
export function wybierz(q, warunek) {
  const w = [];
  for (let i = 0; i < q.czesc.length; i++) { const o = 9 * i, t = q.t; if (warunek(q.nazwy[q.czesc[i]], (t[o] + t[o + 3] + t[o + 6]) / 3, (t[o + 1] + t[o + 4] + t[o + 7]) / 3, (t[o + 2] + t[o + 5] + t[o + 8]) / 3, Math.min(t[o + 2], t[o + 5], t[o + 8]), Math.max(t[o + 2], t[o + 5], t[o + 8]))) w.push(i); }
  const t = new Float32Array(w.length * 9), czesc = new Uint16Array(w.length);
  w.forEach((i, k) => { t.set(q.t.subarray(9 * i, 9 * i + 9), 9 * k); czesc[k] = q.czesc[i]; });
  return { t, czesc, nazwy: q.nazwy };
}
/** Styczna (x, y od osi kanału w miejscu 0) → rozwinięcie (luk, bok). */
export function rozwin(q, r) {
  const t = q.t.slice();
  for (let i = 0; i < t.length; i += 3) { const x = t[i], y = t[i + 1] + r; t[i] = Math.atan2(x, y) * r; t[i + 1] = Math.sqrt(x * x + y * y) - r; }
  return { ...q, t };
}
/** Odcinek R01-Arc / R01-Tunel z pliku leży na łuku wypieku (`lukTN.js`): wprost do (luk, bok). */
export function rozwinLukTN(q, zrodlo, odsuniecie = 2060) {
  const t = q.t.slice();
  for (let i = 0; i < t.length; i += 3) { const x = t[i], y = t[i + 1] + zrodlo + odsuniecie; t[i] = Math.atan2(x, y) * zrodlo; t[i + 1] = Math.sqrt(x * x + y * y) - zrodlo; }
  return { ...q, t };
}
/** Rura z wielokąta [y, z] od x0 do x1 co `krok`, bez denek. */
export function graniastoslup(wielokat, x0, x1, krok = 1000) {
  const n = Math.max(1, Math.ceil((x1 - x0) / krok)), t = [];
  for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n; wielokat.forEach(([y, z], j) => { const [u, w] = wielokat[(j + 1) % wielokat.length]; t.push(a, y, z, b, y, z, b, u, w, a, y, z, b, u, w, a, u, w); }); }
  return { t: Float32Array.from(t), czesc: new Uint16Array(t.length / 9), nazwy: ['kadlub'] };
}
export function pudlo(q) { const w = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], t = q.t; for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { if (t[i + k] < w[k]) w[k] = t[i + k]; if (t[i + k] > w[k + 3]) w[k + 3] = t[i + k]; } return w; }

/** Spójne bryły modelu (wierzchołki sklejone co do centymetra): [{ trojkaty: Int32Array, pudlo, pole }]. */
export function bryly(q) {
  const n = q.czesc.length, klucze = new Map(), oj = [], t = q.t, id = new Int32Array(3 * n);
  const zn = (a) => { while (oj[a] !== a) { oj[a] = oj[oj[a]]; a = oj[a]; } return a; };
  for (let i = 0; i < 3 * n; i++) { const k = `${Math.round(t[3 * i] * 50)},${Math.round(t[3 * i + 1] * 50)},${Math.round(t[3 * i + 2] * 50)}`; let v = klucze.get(k); if (v === undefined) { v = oj.length; oj.push(v); klucze.set(k, v); } id[i] = v; }
  for (let i = 0; i < n; i++) { const a = zn(id[3 * i]), b = zn(id[3 * i + 1]); if (a !== b) oj[a] = b; const c = zn(id[3 * i + 2]), d = zn(id[3 * i]); if (c !== d) oj[c] = d; }
  const w = new Map();
  for (let i = 0; i < n; i++) { const k = zn(id[3 * i]); if (!w.has(k)) w.set(k, []); w.get(k).push(i); }
  return [...w.values()].map((l) => {
    const p = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; let pole = 0;
    for (const i of l) { const o = 9 * i; for (let v = 0; v < 9; v++) { const k = v % 3, x = t[o + v]; if (x < p[k]) p[k] = x; if (x > p[k + 3]) p[k + 3] = x; } const ax = t[o + 3] - t[o], ay = t[o + 4] - t[o + 1], az = t[o + 5] - t[o + 2], bx = t[o + 6] - t[o], by = t[o + 7] - t[o + 1], bz = t[o + 8] - t[o + 2], cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx; pole += Math.sqrt(cx * cx + cy * cy + cz * cz) / 2; }
    return { trojkaty: l, pudlo: p, pole };
  });
}
/** Bez drobiazgów, przez które wolno przelecieć: pręty, kable, poręcze, maszty i małe skrzynki cieńsze niż `cienkie` w dwóch wymiarach. */
export function bezDrobiazgow(q, cienkie = 9, najmniejsze = 14) {
  const zostaje = []; let ile = 0;
  for (const b of bryly(q)) { const d = [0, 1, 2].map((k) => b.pudlo[k + 3] - b.pudlo[k]).sort((a, c) => a - c); if (d[1] < cienkie || d[2] < najmniejsze) { ile += b.trojkaty.length; continue; } zostaje.push(...b.trojkaty); }
  zostaje.sort((a, b) => a - b);
  const t = new Float32Array(zostaje.length * 9), czesc = new Uint16Array(zostaje.length);
  zostaje.forEach((i, k) => { t.set(q.t.subarray(9 * i, 9 * i + 9), 9 * k); czesc[k] = q.czesc[i]; });
  return { t, czesc, nazwy: q.nazwy, pominiete: ile };
}

/**
 * Model prawie symetryczny względem x = 0 (`os` 0) albo osi kanału (`os` 1) → [część symetryczna, reszta]. Bryła jest symetryczna, gdy jej odbicie leży najwyżej `prog` metrów od modelu.
 * Pole części symetrycznej wystarczy upiec do połowy (`lustro`), reszta dostaje własne, małe.
 */
export function rozdzielLustro(q, Bvh, os = 0, prog = 7) {
  const B = new Bvh(q.t), sym = [], inne = []; let z = 12345; const los = () => (z = Math.imul(z ^ (z >>> 15), 0x2c1b3c6d) + 0x297a2d39 >>> 0) / 4294967296;
  for (const b of bryly(q)) {
    let zle = 0, ile = 0;
    for (const i of b.trojkaty) for (let k = 0; k < Math.max(2, Math.min(30, 60 / b.trojkaty.length)); k++) { const o = 9 * i, t = q.t; let u = los(), v = los(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const f = (a) => t[o + a] + (t[o + 3 + a] - t[o + a]) * u + (t[o + 6 + a] - t[o + a]) * v; ile++; if (B.odleglosc(os === 0 ? -f(0) : f(0), os === 1 ? -f(1) : f(1), f(2), prog + 1) > prog) zle++; }
    (zle > ile * .02 ? inne : sym).push(...b.trojkaty);
  }
  const zloz = (l) => { l.sort((a, b) => a - b); const t = new Float32Array(l.length * 9), czesc = new Uint16Array(l.length); l.forEach((i, k) => { t.set(q.t.subarray(9 * i, 9 * i + 9), 9 * k); czesc[k] = q.czesc[i]; }); return { t, czesc, nazwy: q.nazwy }; };
  return [zloz(sym), zloz(inne)];
}

/**
 * Bez naklejek: pasy, znaki i okna to płaskie wielokąty bez grubości, zawieszone do kilkunastu metrów nad ścianą albo posadzką. Naklejka ma za sobą
 * (z jednej strony, na całej powierzchni) bryłę bliżej niż `nad`; prawdziwa blacha tego nie ma i zostaje.
 */
export function bezNaklejek(q, Bvh, nad = 20) {
  const B = new Bvh(q.t), poza = new Uint8Array(q.czesc.length); let ile = 0;
  for (const b of bryly(q)) {
    const g = [0, 1, 2].map((k) => b.pudlo[k + 3] - b.pudlo[k]), i0 = b.trojkaty[0], t = q.t, n = [0, 0, 0]; if (Math.min(...g) > 40) continue;
    { const o = 9 * i0, ex = t[o + 3] - t[o], ey = t[o + 4] - t[o + 1], ez = t[o + 5] - t[o + 2], fx = t[o + 6] - t[o], fy = t[o + 7] - t[o + 1], fz = t[o + 8] - t[o + 2]; n[0] = ey * fz - ez * fy; n[1] = ez * fx - ex * fz; n[2] = ex * fy - ey * fx; const l = Math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2); if (l < 1e-6) continue; for (let k = 0; k < 3; k++) n[k] /= l; }
    let lo = Infinity, hi = -Infinity; for (const i of b.trojkaty) for (let v = 0; v < 9; v += 3) { const h = t[9 * i + v] * n[0] + t[9 * i + v + 1] * n[1] + t[9 * i + v + 2] * n[2]; lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > 1) continue;
    const za = [0, 0]; let prob = 0;
    for (const i of b.trojkaty) { const o = 9 * i; for (const [u, v] of [[1 / 3, 1 / 3], [.1, .1], [.8, .1], [.1, .8]]) { const f = (a) => t[o + a] + (t[o + 3 + a] - t[o + a]) * u + (t[o + 6 + a] - t[o + a]) * v, x = f(0), y = f(1), z = f(2); prob++; for (const [k, s] of [[0, 1], [1, -1]]) if (B.przeciety(x + s * n[0] * .05, y + s * n[1] * .05, z + s * n[2] * .05, x + s * n[0] * nad, y + s * n[1] * nad, z + s * n[2] * nad)) za[k]++; } if (prob > 400) break; }
    if (Math.max(...za) >= prob * .9) { for (const i of b.trojkaty) poza[i] = 1; ile += b.trojkaty.length; }
  }
  let nr = -1; return { ...wybierz(q, () => !poza[++nr]), naklejek: ile };
}
