#!/usr/bin/env node
// STATKI DLA PALMA NOVA, krok 1 z 2: gotowe modele gry `assets/terra-nova/tor21-statki/statek-<nazwa>.glb` (trzy poziomy) → surowe narożniki dla
// części `scripts/blender/tor21/miasto-b/ruch/zestaw.py`, która je woła sama. Modeli nie zmienia.
//   node scripts/miastoB-statki.mjs [jacht liniowiec kurier]   → .tmp/miasto-b/statki/<nazwa>-<poziom>.bin: f32 × 10 na narożnik (x, y, z, nx, ny, nz, r, g, b, kod)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), WY = path.join(KORZEN, '.tmp/miasto-b/statki'); globalThis.self ??= globalThis; fs.mkdirSync(WY, { recursive: true }); await MeshoptDecoder.ready;
for (const nazwa of process.argv.slice(2).length ? process.argv.slice(2) : ['jacht', 'liniowiec', 'kurier']) {
  const b = fs.readFileSync(path.join(KORZEN, `assets/terra-nova/tor21-statki/statek-${nazwa}.glb`)), { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
  scene.traverse((m) => {
    if (!m.isMesh) return; const g = m.geometry, i = g.index, A = [g.attributes.position, g.attributes.normal, g.attributes.color], o = new Float32Array(i.count * 10);
    for (let k = 0; k < i.count; k++) { const v = i.getX(k), t = [A[0].getX(v), A[0].getY(v), A[0].getZ(v), A[1].getX(v), A[1].getY(v), A[1].getZ(v), A[2].getX(v), A[2].getY(v), A[2].getZ(v), A[2].getW(v)]; o.set(t, k * 10); }
    fs.writeFileSync(path.join(WY, `${nazwa}-${m.name.replace('poziom', '')}.bin`), Buffer.from(o.buffer)); console.log(`${nazwa} ${m.name}: ${i.count / 3} trójkątów`);
  });
}
