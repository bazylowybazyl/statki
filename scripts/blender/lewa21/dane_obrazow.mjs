#!/usr/bin/env node
// DANE DO OBRAZÓW LEWEJ STRONY W BLENDERZE (`render_port.py`, `podglad.py statki=1`): układ prosto z modułu gry i gotowe siatki innych części w surowych tablicach.
//   node scripts/blender/lewa21/dane_obrazow.mjs        po każdej zmianie układu, modeli toru albo małych statków; sam pokład liczą generatory, bez plików
// Zapisuje do wspólnego .tmp/lewa21/ głównego folderu: obrazy.json (przęsła stacji PORT, otwory, odcinki, łoża, statki, malowania), raw/<model>.{json,bin} i raw-lewa/ (gotowy pokład, do oglądania eksportu: `gra=1`, LEWA_GRA=<poziom>).
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const KORZEN = resolve(dirname(fileURLToPath(import.meta.url)), '../../..'), WY = join(dirname(resolve(KORZEN, execSync('git rev-parse --git-common-dir', { cwd: KORZEN, encoding: 'utf8' }).trim())), '.tmp/lewa21'), I = (p) => import(pathToFileURL(join(KORZEN, 'src', p)).href);
const [{ zbudujUklad }, { dodajPlanete }, { describePlanet }, { wejscieStoczni }, { ustawPrzerwe21 }, X] = await Promise.all([I('gra/mapaUkladu.js'), I('gra/planeta21/modul.js'), I('3d/planetGen/planetGenSpec.js'), I('gra/stocznia/stanStoczni.js'), I('game/tor21/przerwa21.js'), I('game/ringStocznia/lewa21.js')]);
const mapa = zbudujUklad(undefined, { orbity: 10 }); dodajPlanete(mapa, describePlanet({ type: 'terran', seed: 21 }).rKm * 1000, 'ring'); const o = ustawPrzerwe21(wejscieStoczni(mapa, [], 'C').orbita), L = X.utworzLewa21(o), moduly = [], loza = [];
for (let k = -9; k <= -5; k++) L.moduly(k, (id, s, odmiana, zwrot, bok, dl) => moduly.push({ przeslo: k, id, s, odmiana, zwrot, bok, dl }));
const port = L.parkingi.find((p) => p.id === 'PORT'); for (let i = 0; i < port.miejsca; i++) loza.push({ ...L.loze('PORT', i, {}) });
for (const k of ['raw', 'raw-lewa']) mkdirSync(join(WY, k), { recursive: true }); const lakiery = JSON.parse(readFileSync(join(KORZEN, 'assets/terra-nova/lewa21/lewa21.json'), 'utf8')).lakiery;
writeFileSync(join(WY, 'obrazy.json'), JSON.stringify({ krok: o.krok, moduly, loza, otwory: L.otwory, odcinki: L.odcinki, profileZjazdu: X.PROFILE_ZJAZDU, statki: X.STATKI_LEWA, lakiery }));

await MeshoptDecoder.ready; globalThis.self ??= globalThis; let MB = 0;
const TOR = ['szyny-zejscie', 'szyny-poklad', 'szyny-rampa', 'szyny-rampa-wysoka', 'szyna-kolejki', 'lacznica-szyna', 'winda-gracza', 'winda-gracza-pomost', 'winda-statkow', 'winda-statkow-pomost', 'wykop-stromy', 'wykop-kolejki', 'portal-stromy', 'platforma-atlas', ...['liniowiec', 'jacht', 'niszczyciel', 'fregata', 'kurier'].map((n) => 'platforma-' + n)];
const LEWA = 'assets/terra-nova/lewa21/', pokladowe = readdirSync(join(KORZEN, LEWA)).filter((f) => f.endsWith('.glb') && !f.startsWith('statek-')).map((f) => LEWA + f);
for (const f of [...TOR.map((n) => `assets/terra-nova/tor21/${n}.glb`), ...X.STATKI_LEWA.filter((s) => !s.gotowy).map((s) => LEWA + s.id + '.glb'), ...pokladowe]) {
  if (!existsSync(join(KORZEN, f))) { console.warn('brak ' + f); continue; }
  const b = readFileSync(join(KORZEN, f)), { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''), opis = {}, k = []; let od = 0;
  const wez = (a, n) => { const t = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let q = 0; q < n; q++) t[i * n + q] = a.getComponent(i, q); k.push(Buffer.from(t.buffer)); const r = [od, a.count, n, 'f4']; od += t.byteLength; return r; };
  scene.updateMatrixWorld(true); scene.traverse((m) => { if (!m.isMesh) return; const g = m.geometry; g.applyMatrix4(m.matrixWorld); const A = g.attributes, w = { p: wez(A.position, 3), n: wez(A.normal, 3) }; if (A.color) w.c = wez(A.color, 4); const i = Uint32Array.from(g.index.array); k.push(Buffer.from(i.buffer)); w.idx = [od, i.length, 1, 'u4']; od += i.byteLength; opis[m.name] = w; });
  const n = join(WY, pokladowe.includes(f) ? 'raw-lewa' : 'raw', basename(f, '.glb')); writeFileSync(n + '.json', JSON.stringify(opis)); writeFileSync(n + '.bin', Buffer.concat(k)); MB += od / 1048576;
}
console.log(`obrazy.json: ${moduly.length} modułów, ${loza.length} łóż; raw: ${MB.toFixed(0)} MB → ${WY}`);
