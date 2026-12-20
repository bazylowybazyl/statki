#!/usr/bin/env node
// ============================================================
// MASZYNY MARSA → PLIKI GRY (reguła `mysliwce-gra`, „Maszyny Marsa”).
//
// Myśliwiec F-21 i bombowiec B-06 Marsa (generatory `scripts/blender/mars/eskadra/`) wypuszcza każdy okręt zbudowany przez
// Marsa (klucz modelu `*-mars`). Trzy poziomy gry składa Blender Z BRYŁ (`oddalenie.py`, `LIMITY`): LOD 0 — bryły
// z detalami (pełny model gry), LOD 1 — sylwetka z detalami, LOD 2 — sama sylwetka. Pełnego modelu sceny (90 / 260 tys.
// trójkątów, tysiące osobnych części) gra nie używa i nie odchudza go automatem (reguła `okrety-glb`, „POZIOMY
// UPROSZCZONE Z BLENDERA”).
//
// Kroki:
//   1. (`--blender`) Blender w tle: `scena.py -- mysliwiec lod` i `-- bombowiec lod` → `.tmp/blender/eskadra-mars/eksport/
//      <maszyna>-mars-lod{0,1,2}.glb` (katalog roboczy tego repozytorium; ~3 s na maszynę);
//   2. każdy poziom tą samą drogą co maszyny TN (`konwertujMaszyne` z `mysliwce-glb-gry.mjs`: orientacja ścian, test
//      widoczności z 96 kierunków, normalne z kątem załamania, stożki żaru za dyszami), bez odchudzania (budżet = plik);
//      materiały `Mars • *` → części malowania Marsa (`MAPA_MARSA`), ton = jasność materiału względem barwy części;
//      dysze z obiektów `Dysza •` poziomu 0; środek obrysu i promień z poziomu 0 wspólne dla wszystkich poziomów;
//   3. zapis: `assets/fighters3d/<rodzaj>.bin` (+ wpis w `modele.json`) i `assets/lod3d/<rodzaj>-lod{1,2}.bin`.
//
// Użycie:  node scripts/mysliwce-mars-gry.mjs [--blender] [fighter-mars|bomber-mars…] [--zrodlo=<katalog>] [--podglad=<katalog PNG>]
//   Blender: zmienna BLENDER albo domyślna ścieżka Blendera 5.2. Potem: `node --test tests/lodMaszynMarsa.test.mjs`.
// ============================================================
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { czytajGlb, zapiszPng } from './statki-glb-gry.mjs';
import { konwertujMaszyne, zapiszBin, spriteRoli, trojkatyMaszyny, podglad } from './mysliwce-glb-gry.mjs';
import { FIGHTER_PART as P, FIGHTER_PAINT, FIGHTER_TONE_GAIN } from '../src/3d/fighters/fighters.tsl.js';
import { FIGHTER_LAMP_TONE } from '../src/3d/fighters/fighterModels.js';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BLENDER = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';

/** Maszyny Marsa: rodzaj obrazu, maszyna generatora, promień i sprite roli (jak `MASZYNY` TN: myśliwiec i bombowiec). */
export const MASZYNY_MARSA = [
  { rodzaj: 'fighter-mars', zrodlo: 'mysliwiec-mars', argument: 'mysliwiec', promienRoli: 12, sprite: spriteRoli(12, 1, 1) },
  { rodzaj: 'bomber-mars', zrodlo: 'bombowiec-mars', argument: 'bombowiec', promienRoli: 16, sprite: spriteRoli(16, 0.95, 1.45) }
];

/** Materiał `Mars • <nazwa>` → część obrazu (lampy: [LAMPA, ton barwy]). */
export const MAPA_MARSA = Object.freeze({
  jasny: P.MARS_JASNY, szary: P.MARS_SZARY, pancerz: P.MARS_PANCERZ, tytan: P.MARS_TYTAN, ciemny: P.MARS_CIEMNY,
  grafit: P.MARS_GRAFIT, stal: P.MARS_STAL, wnetrze: P.MARS_WNETRZE, szew: P.MARS_WNETRZE, czerwien: P.MARS_CZERWIEN,
  rdza: P.MARS_CZERWIEN, nikiel: P.STEEL, srebro: P.STEEL, szklo: P.GLASS, dysza: P.NOZZLE,
  led: [P.LAMP, FIGHTER_LAMP_TONE.red], lod: [P.LAMP, FIGHTER_LAMP_TONE.blue],
  bialy: [P.LAMP, FIGHTER_LAMP_TONE.white], okno: [P.LAMP, FIGHTER_LAMP_TONE.white]
});
const nazwaMaterialu = (m) => String(m || '').replace(/\.\d+$/, '').replace(/^Mars • /, '');

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const jasnoscHex = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * lin((n >> 16 & 255) / 255) + 0.7152 * lin((n >> 8 & 255) / 255) + 0.0722 * lin((n & 255) / 255); };

/** Mapa części dla `trojkatyMaszyny`: część z nazwy materiału, ton = jasność materiału GLB względem barwy części (×(1 ± 0,15)). */
export function mapaMarsa(glb) {
  const tony = new Map();
  for (const m of glb.json.materials || []) {
    const n = nazwaMaterialu(m.name), w = MAPA_MARSA[n];
    if (w === undefined || Array.isArray(w)) continue;
    const c = m.pbrMetallicRoughness?.baseColorFactor || [1, 1, 1];
    const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], Lc = jasnoscHex(FIGHTER_PAINT[w]);
    tony.set(n, Math.max(0, Math.min(1, 0.5 + (L / Math.max(1e-6, Lc) - 1) / FIGHTER_TONE_GAIN)));
  }
  return {
    czesc: (mat) => { const w = MAPA_MARSA[nazwaMaterialu(mat)]; return w === undefined ? null : Array.isArray(w) ? w[0] : w; },
    ton: (mat) => { const n = nazwaMaterialu(mat), w = MAPA_MARSA[n]; return Array.isArray(w) ? w[1] : tony.get(n) ?? 0.5; }
  };
}

/** Wyloty dysz z obiektów `Dysza •` (układ kontraktu): tył obiektu, środek, promień żaru (część DYSZA). */
export function dyszeMarsa(glb) {
  const { obiekty } = trojkatyMaszyny(glb, mapaMarsa(glb));
  const out = [];
  for (const [nazwa, o] of obiekty) {
    if (!/^Dysza/.test(nazwa)) continue;
    let x0 = Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let t = 0; t < o.mat.length; t++) {
      for (let k = 0; k < 3; k++) {
        const i = t * 9 + k * 3, x = o.tri[i], y = o.tri[i + 1], z = o.tri[i + 2];
        if (x < x0) x0 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
    }
    const zc = (z0 + z1) / 2;
    // promień żaru: odległość punktów części DYSZA od osi (oś w środku obrysu obiektu)
    let r = 0;
    for (let t = 0; t < o.mat.length; t++) {
      if (Math.floor(o.mat[t] / 16) !== P.NOZZLE) continue;
      for (let k = 0; k < 3; k++) { const i = t * 9 + k * 3; r = Math.max(r, Math.hypot(o.tri[i + 1] - (y0 + y1) / 2, o.tri[i + 2] - zc)); }
    }
    out.push({ nazwa, x: x0, y: (y0 + y1) / 2, z: zc, promien: r || Math.min(y1 - y0, z1 - z0) * 0.35 });
  }
  return out.sort((a, b) => a.y - b.y);
}

function blender(m) {
  const r = spawnSync(BLENDER, ['--background', '--factory-startup', '--python-exit-code', '1', '-P',
    path.join(KORZEN, 'scripts/blender/mars/eskadra/scena.py'), '--', m.argument, 'lod'], { cwd: KORZEN, encoding: 'utf8' });
  const log = `${r.stdout || ''}${r.stderr || ''}`;
  for (const l of log.split('\n')) if (/trójkątów|Error/.test(l)) console.log(`  [blender] ${l.trim()}`);
  if (r.status !== 0) throw new Error(`Blender (${m.zrodlo}) — kod ${r.status}`);
}

/** Trzy poziomy jednej maszyny: { poziomy: [{ dane, raport }…], dysze }. */
export async function konwertujMaszyneMarsa(m, katalog) {
  const plik = (l) => path.join(katalog, `${m.zrodlo}-lod${l}.glb`);
  const b0 = fs.readFileSync(plik(0));
  const glb0 = czytajGlb(b0);
  const dysze = dyszeMarsa(glb0);
  const poziomy = [];
  let rama = null;
  for (let l = 0; l <= 2; l++) {
    const buf = l ? fs.readFileSync(plik(l)) : b0;
    const r = await konwertujMaszyne(buf, { ...m, budzet: Infinity, dysze, mapa: mapaMarsa(czytajGlb(buf)), rama });
    if (r.raport.nieznaneMaterialy.length) throw new Error(`${m.zrodlo} LOD ${l}: nieznane materiały ${r.raport.nieznaneMaterialy.join(', ')}`);
    rama = rama || r.raport.rama;
    poziomy.push(r);
  }
  return { poziomy, dysze };
}

const glowny = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (glowny) {
  const arg = process.argv.slice(2);
  const opcja = (n, d) => { const a = arg.find((s) => s.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
  const wybrane = arg.filter((s) => !s.startsWith('--'));
  const lista = wybrane.length ? MASZYNY_MARSA.filter((m) => wybrane.includes(m.rodzaj) || wybrane.includes(m.zrodlo)) : MASZYNY_MARSA;
  const katalog = path.resolve(opcja('zrodlo', path.join(KORZEN, '.tmp', 'blender', 'eskadra-mars', 'eksport')));
  const podgladDir = opcja('podglad', null);
  const opisPlik = path.join(KORZEN, 'assets', 'fighters3d', 'modele.json');
  const opis = JSON.parse(fs.readFileSync(opisPlik, 'utf8'));
  for (const m of lista) {
    if (arg.includes('--blender')) blender(m);
    const t0 = Date.now();
    const { poziomy, dysze } = await konwertujMaszyneMarsa(m, katalog);
    poziomy.forEach(({ dane, raport }, l) => {
      const bin = zapiszBin(dane);
      const cel = l ? path.join(KORZEN, 'assets', 'lod3d', `${m.rodzaj}-lod${l}.bin`) : path.join(KORZEN, 'assets', 'fighters3d', `${m.rodzaj}.bin`);
      fs.writeFileSync(cel, bin);
      if (!l) {
        const { rama, ...reszta } = raport;
        opis[m.rodzaj] = { plik: `${m.rodzaj}.bin`, bajty: bin.length, zrodlo: `eskadra-mars/${m.zrodlo}-lod0.glb`,
          maszyna: `${m.zrodlo} (generator scripts/blender/mars/eskadra, oddalenie.py — styl 1)`, dyszeEksportu: dysze.length,
          poziomy: poziomy.map((p) => p.raport.trojkaty), ...reszta };
      }
      console.log(`${m.rodzaj} LOD ${l}: ${raport.zrodloTrojkaty} → widoczne ${raport.widoczne} → ${raport.trojkaty} trójkątów, ` +
        `promień ${raport.promien}, ${raport.wymiary.dlugosc} × ${raport.wymiary.rozpietosc} j. → ${path.relative(KORZEN, cel)}`);
    });
    console.log(`${m.rodzaj}: dysze ${dysze.map((d) => `${d.nazwa} (${d.x.toFixed(2)}, ${d.y.toFixed(2)}, ${d.z.toFixed(2)}) r ${d.promien.toFixed(2)}`).join('; ')}, ${Date.now() - t0} ms`);
    if (podgladDir) {
      fs.mkdirSync(podgladDir, { recursive: true });
      for (let l = 0; l <= 2; l++) for (const [nazwa, o] of [['gora', { tilt: 0 }], ['skos', { tilt: 0.7, obrot: 0.5 }], ['bok', { tilt: 1.45, obrot: 1.2 }]]) {
        const r = podglad(poziomy[l].dane, o);
        fs.writeFileSync(path.join(podgladDir, `${m.rodzaj}-lod${l}-${nazwa}.png`), await zapiszPng(r.w, r.h, r.rgba));
      }
    }
  }
  fs.writeFileSync(opisPlik, JSON.stringify(opis, null, 1) + '\n');
}
