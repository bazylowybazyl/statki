// scripts/obrysy-kadlubow-ruchu.mjs
//
// OBRYSY KADŁUBÓW RUCHU v2 → src/data/trafficHullOutlines.js (2026-12-03, ruch cywilny tylko w 3D).
//
// Kadłub ruchu rysuje model 3D (src/data/trafficHullModels.js), a fizyka, kolizje i trafienia liczą się dalej z maski
// sprite'a kadłuba (HullBodies.createHull). Model, który nie powstał na sprite'cie swojego kadłuba (model zastępczy albo
// wariant frachtowca innej proporcji), gra kładzie na prostokącie obrysu ALFY sprite'a (`fit` w shipGlb.js): skala
// jednakowa „zmieść się” w długość i szerokość obrysu, środek w środku obrysu. Ten skrypt mierzy obrysy (alfa > 128)
// w jednostkach gry (płótno sprite'a × getHullRenderSize — jak kadłub NPC) i zapisuje tabelę.
//
// Użycie:  node scripts/obrysy-kadlubow-ruchu.mjs            — porównanie z tabelą (kod wyjścia 1 przy różnicy)
//          node scripts/obrysy-kadlubow-ruchu.mjs --zapisz   — nowa tabela
// Nowy kadłub ruchu albo nowy sprite → --zapisz (strażnik tests/trafficHullModels.test.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPng } from './webgpu/png.mjs';
import { TRAFFIC_HULLS, trafficHullRenderSize } from '../src/data/trafficHulls.js';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CEL = path.join(KORZEN, 'src', 'data', 'trafficHullOutlines.js');
const PROG_ALFY = 128;

const r2 = (v) => Math.round(v * 100) / 100;

/**
 * Obrys alfy sprite'a kadłuba ruchu `id`: [długość, szerokość, środek x, środek y] w j. gry, środek względem środka
 * płótna, y jak na sprite'cie (w dół = prawa burta).
 */
export function trafficHullOutline(id) {
  const hull = TRAFFIC_HULLS[id];
  const img = readPng(fileURLToPath(hull.sprite));
  const { width: W, height: H, data } = img;
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] <= PROG_ALFY) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error(`${id}: sprite bez alfy`);
  const size = trafficHullRenderSize(id);
  const k = size.w / W;
  return [r2((x1 - x0 + 1) * k), r2((y1 - y0 + 1) * k), r2(((x0 + x1 + 1) / 2 - W / 2) * k), r2(((y0 + y1 + 1) / 2 - H / 2) * k)];
}

export function allOutlines() {
  const out = {};
  for (const id of Object.keys(TRAFFIC_HULLS)) out[id] = trafficHullOutline(id);
  return out;
}

function source(outlines) {
  const rows = Object.entries(outlines).map(([id, o]) => `  ${id}: Object.freeze([${o.join(', ')}])`).join(',\n');
  return `// src/data/trafficHullOutlines.js
//
// PLIK GENEROWANY — node scripts/obrysy-kadlubow-ruchu.mjs --zapisz (nie edytuj ręcznie).
// Obrys alfy sprite'a każdego kadłuba ruchu v2 (TRAFFIC_HULLS) w j. gry: [długość, szerokość, środek x, środek y]
// względem środka płótna, y jak na sprite'cie (w dół = prawa burta). Na ten prostokąt gra kładzie model 3D kadłuba,
// który nie powstał na jego sprite'cie (src/data/trafficHullModels.js, \`fit\`).
export const TRAFFIC_HULL_OUTLINES = Object.freeze({
${rows}
});
`;
}

const glowny = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (glowny) {
  const outlines = allOutlines();
  const text = source(outlines);
  if (process.argv.includes('--zapisz')) {
    fs.writeFileSync(CEL, text);
    console.log(`zapisane: ${path.relative(KORZEN, CEL)} (${Object.keys(outlines).length} kadłubów)`);
  } else {
    const old = fs.existsSync(CEL) ? fs.readFileSync(CEL, 'utf8') : '';
    if (old.replace(/\r\n/g, '\n') === text) console.log('tabela aktualna');
    else { console.log('tabela NIEAKTUALNA — node scripts/obrysy-kadlubow-ruchu.mjs --zapisz'); process.exitCode = 1; }
  }
}
