// node scripts/zlomiarze-podglad.mjs
// Kopie GLB do ujęć kart G w Blenderze. Gra nakłada tę samą farbę przy budowie partii płyt.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { MODELE_SZKIELETU, plikiModelu } from '../src/okrety-szkielet/modele.js';
import { oznaczeniaTN, przemalujZlomiarzy } from '../src/3d/okretySzkielet/barwyZlomiarzy.js';
import { czytajGlb } from './statki-glb-gry.mjs';

mkdirSync('.tmp/zlomiarze', { recursive: true });
for (const [k, model] of Object.entries(MODELE_SZKIELETU)) {
  if (!model.zlomiarze) continue;
  const plik = readFileSync('.' + plikiModelu(k).glb), { json } = czytajGlb(plik);
  json.materials = json.materials.map(przemalujZlomiarzy);
  for (const mesh of json.meshes) {
    mesh.primitives = mesh.primitives.filter(p => !oznaczeniaTN(json.materials[p.material].name));
    if (!mesh.primitives.length) throw new Error(`${k}: pusta siatka ${mesh.name}`);
  }
  // Zmienia się tylko pierwsza sekcja (JSON), wyrównana spacjami do 4 bajtów.
  const opis = Buffer.from(JSON.stringify(json)), n = (opis.length + 3) & ~3;
  const kopia = Buffer.concat([plik.subarray(0, 20), opis, Buffer.alloc(n - opis.length, 32), plik.subarray(20 + plik.readUInt32LE(12))]);
  kopia.writeUInt32LE(kopia.length, 8);
  kopia.writeUInt32LE(n, 12);
  writeFileSync(`.tmp/zlomiarze/${k}.glb`, kopia);
}
