// scripts/kadluby-ruchu-3d.mjs
//
// KADŁUBY RUCHU v2 Z MODELI 3D (2026-12-03, ruch cywilny tylko w 3D; decyzja sesji prowadzącej: maska fizyki kadłuba =
// rzut modelu z góry, długość kadłuba z danych gry, szerokość z modelu). Dla każdego kadłuba z src/data/trafficHullModels.js
// (bez okrętów z ramą NPC i bez kadłubów z gotowym sprite'em z rzutu — megafrachtowiec):
//  1. ułożenie modelu na kadłubie `uklad` [skala, dx, dy]: długość modelu = długość kadłuba (TRAFFIC_HULL_OUTLINES —
//     obrys dawnego sprite'a, zamrożony), środek x jak dawny obrys, oś modelu na osi kadłuba; model z `fit: false`
//     (prom — plik już leży na kadłubie) — bez zmian;
//  2. sprite kadłuba = rzut tak ułożonego modelu z góry na płótnie o wymiarach dawnego (TRAFFIC_HULLS.png — ten sam
//     rozmiar w grze i ta sama skala px → j.): assets/ships/ruch/<id>.png, kadłuby z ładunkiem także <id>_empty.png
//     (bez kontenerów i pokryw ładowni);
//  3. dysze MAIN (markery px sprite'a) i ich osie w 3D (mainNozzleAxes.js) z raportu eksportu (`silnikiMain`), mostek
//     z raportu (`mostek.srodek`) — j. gry;
// i zapisuje src/data/trafficHullLayouts.js. Źródło rzutu — eksport z .tmp/blender (jak scripts/statki-glb-gry.mjs);
// pudło modelu — plik gry assets/ships3d/<plik>.glb (to, co gra rysuje).
//
// Użycie: node scripts/kadluby-ruchu-3d.mjs [id…] [--bez-sprite]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MODELE, rzutZGory, zapiszPng, sciezkaZrodla } from './statki-glb-gry.mjs';
import { parseShipGlb } from '../src/3d/ships3d/ships/shipGlb.js';
import { TRAFFIC_HULLS, trafficHullRenderSize } from '../src/data/trafficHulls.js';
import { TRAFFIC_HULL_MODELS } from '../src/data/trafficHullModels.js';
import { TRAFFIC_HULL_OUTLINES } from '../src/data/trafficHullOutlines.js';

const KORZEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CEL = path.join(KORZEN, 'src', 'data', 'trafficHullLayouts.js');
const KATALOG_SPRITE = 'assets/ships/ruch';
const BEZ_LADUNKU = /^detal__(kontener|pokrywa)-/;
// Kadłuby, których płótno ma wariant pustej ładowni (tabele ładunku: cargoBays.js, cargoContainers.js)
const Z_LADOWNIA = new Set(['inter_station_shuttle', 'container_ship', 'long_haul_freighter', 'heavy_freighter']);
// Sprite wspólny: kadłub o tym samym modelu i ułożeniu (promy z ludźmi na kadłubach frachtowców)
const SPRITE_Z = { crew_shuttle: 'inter_station_shuttle', crew_liner: 'container_ship', colony_liner: 'long_haul_freighter' };

const r3 = (v) => Math.round(v * 1000) / 1000;
const r1 = (v) => Math.round(v * 10) / 10;

async function pudloPliku(file) {
  const buf = fs.readFileSync(path.join(KORZEN, 'assets', 'ships3d', `${file}.glb`));
  const d = await parseShipGlb(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  return d.bounds;
}

/** Wpis narzędzia i jego `uklad` (eksport → plik gry) dla pliku modelu. */
function wpisNarzedzia(file) {
  const m = MODELE.find((t) => t.zrodlo === file);
  if (!m) throw new Error(`${file}: brak wpisu MODELE w scripts/statki-glb-gry.mjs`);
  const u = m.uklad || {};
  return { m, su: Number(u.skala) > 0 ? Number(u.skala) : 1, dux: Number(u.dx) || 0, duy: Number(u.dy) || 0 };
}

function raportEksportu(m) {
  const p = path.join(path.dirname(sciezkaZrodla(m)), 'raport.json');
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}

export async function ulozenie(id) {
  const t = TRAFFIC_HULL_MODELS[id];
  const { m, su, dux, duy } = wpisNarzedzia(t.file);
  let uklad = [1, 0, 0];
  if (t.fit) {
    const b = await pudloPliku(t.file);
    const o = TRAFFIC_HULL_OUTLINES[id];
    // `fitWidth` — szerokość modelu = szerokość dawnego obrysu (długość do 97% płótna): kadłub za wąski na znaczniki
    const size0 = trafficHullRenderSize(id);
    const lx = b.max[0] - b.min[0], ly = b.max[1] - b.min[1];
    const s = t.fitWidth ? Math.min(o[1] / ly, 0.97 * size0.w / lx) : o[0] / lx;
    uklad = [s, (t.fitWidth ? 0 : o[2]) - s * (b.max[0] + b.min[0]) * 0.5, -s * (b.max[1] + b.min[1]) * 0.5];
  }
  uklad = [Number(uklad[0].toPrecision(6)), r3(uklad[1]), r3(uklad[2])];
  const [s, dx, dy] = uklad;
  // eksport → kadłub: najpierw `uklad` narzędzia (plik gry), potem ułożenie na kadłubie
  const naKadlub = (x, y, z) => [(x * su + dux) * s + dx, (y * su + duy) * s + dy, z * su * s];
  const size = trafficHullRenderSize(id);
  const png = TRAFFIC_HULLS[id].png;
  const pxNaJ = png[0] / size.w;
  const raport = raportEksportu(m);
  // dysze MAIN: wylot dzwonu; pary jedna nad drugą (to samo x, y) rozsunięte o ±1 j. — górna dalej od osi, dolna bliżej
  // (marker w rzucie trafia we własną oś — wzór megafrachtowca)
  const dysze = (raport?.silnikiMain || []).map((n) => {
    const w = n.wylot || n.os;
    const [x, y, z] = naKadlub(w[0], w[1], w[2] || 0);
    return { x, y, z, r: (Number(n.promien) || 5) * su * s };
  });
  for (const a of dysze) {
    const para = dysze.find((b) => b !== a && Math.abs(b.x - a.x) < 0.5 && Math.abs(b.y - a.y) < 0.5);
    if (!para) continue;
    const out = (a.z > para.z ? 1 : -1) * (a.y >= 0 ? 1 : -1) * (Math.abs(a.y) < 0.5 ? 0 : 1);
    a.ys = a.y + out;
  }
  const main = dysze.map((a) => [r1(a.x * pxNaJ), r1(-(a.ys ?? a.y) * pxNaJ), r1(2 * a.r * pxNaJ)]);
  const axes = dysze.map((a) => [r1(a.x), r1(a.ys ?? a.y), r1(a.z), r1(a.r)]);
  const mostek = raport?.mostek?.srodek ? naKadlub(raport.mostek.srodek[0], raport.mostek.srodek[1], raport.mostek.srodek[2]).map(r1) : null;
  return {
    id, t, m, uklad, ukladZrodla: [su * s, dux * s + dx, duy * s + dy],
    pxNaJ, polX: size.w / 2, polY: png[1] / (2 * pxNaJ), png, main, axes, mostek
  };
}

function zrodlo(entries) {
  const rows = entries.map((e) => {
    const spr = SPRITE_Z[e.id] || e.id;
    const sprite = `new URL('../../${KATALOG_SPRITE}/${spr}.png', import.meta.url).href`;
    const empty = Z_LADOWNIA.has(spr) ? `, empty: new URL('../../${KATALOG_SPRITE}/${spr}_empty.png', import.meta.url).href` : '';
    return `  ${e.id}: Object.freeze({\n    file: '${e.t.file}', uklad: Object.freeze([${e.uklad.join(', ')}]),\n    sprite: ${sprite}${empty},\n` +
      `    main: Object.freeze(${JSON.stringify(e.main)}),\n    axes: Object.freeze(${JSON.stringify(e.axes)}),\n    bridge: ${e.mostek ? `Object.freeze(${JSON.stringify(e.mostek)})` : 'null'}\n  })`;
  }).join(',\n');
  return `// src/data/trafficHullLayouts.js
//
// PLIK GENEROWANY — node scripts/kadluby-ruchu-3d.mjs (nie edytuj ręcznie).
// Kadłuby ruchu v2 z modeli 3D (src/data/trafficHullModels.js), j. gry w układzie modeli (X dziób, Y = −y sprite'a, Z w górę):
//   uklad   [skala, dx, dy] — punkt pliku gry (x, y, z) → (skala · x + dx, skala · y + dy, skala · z)
//   sprite  maska fizyki kadłuba = rzut ułożonego modelu z góry (płótno TRAFFIC_HULLS.png); empty — bez ładunku
//   main    dysze MAIN [x, y, d] w px sprite'a od środka płótna (y w dół) — TRAFFIC_HULLS.main
//   axes    wyloty dysz MAIN [x, y, z, r] (mainNozzleAxes.js), bridge — środek mostka modelu [x, y, z] (raport eksportu)
export const TRAFFIC_HULL_LAYOUTS = Object.freeze({
${rows}
});
`;
}

const glowny = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (glowny) {
  const arg = process.argv.slice(2);
  const ids = Object.keys(TRAFFIC_HULL_MODELS).filter((id) => {
    const t = TRAFFIC_HULL_MODELS[id];
    return !t.frame && t.file !== 'megafrachtowiec-tn';
  });
  const entries = [];
  for (const id of ids) {
    const e = await ulozenie(id);
    entries.push(e);
    console.log(`${id.padEnd(22)} ${e.t.file.padEnd(18)} skala ${e.uklad[0]}  dysze ${e.main.length}`);
    if (arg.includes('--bez-sprite') || SPRITE_Z[id]) continue;
    const zr = fs.readFileSync(sciezkaZrodla(e.m));
    const uk = { skala: e.ukladZrodla[0], dx: e.ukladZrodla[1], dy: e.ukladZrodla[2] };
    const opt = { pxNaJ: e.pxNaJ, polX: e.polX, polY: e.polY, uklad: uk };
    fs.mkdirSync(path.join(KORZEN, KATALOG_SPRITE), { recursive: true });
    const r = rzutZGory(zr, opt);
    if (r.w !== e.png[0] || r.h !== e.png[1]) console.warn(`  ${id}: płótno ${r.w} × ${r.h} ≠ ${e.png.join(' × ')}`);
    fs.writeFileSync(path.join(KORZEN, KATALOG_SPRITE, `${id}.png`), await zapiszPng(r.w, r.h, r.rgba));
    if (Z_LADOWNIA.has(id)) {
      const p = rzutZGory(zr, { ...opt, bezObiektow: BEZ_LADUNKU });
      fs.writeFileSync(path.join(KORZEN, KATALOG_SPRITE, `${id}_empty.png`), await zapiszPng(p.w, p.h, p.rgba));
    }
  }
  fs.writeFileSync(CEL, zrodlo(entries));
  console.log(`zapisane: ${path.relative(KORZEN, CEL)} (${entries.length} kadłubów), sprite'y w ${KATALOG_SPRITE}/`);
}
